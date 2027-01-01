package dev.brahmkshatriya.echo.extension.nalivycore;

import org.mozilla.javascript.Context;
import org.mozilla.javascript.Function;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;
import org.mozilla.javascript.Undefined;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * Runs the Nalivy Core JavaScript (base/nalivy-core/main.js) inside Rhino and
 * gives it the small "myspoti" host API that the script needs.
 *
 * Only synchronous, blocking hooks are exposed: audio-source, download-source
 * and status. Calls are serialized because a Rhino scope is not thread safe.
 */
public final class NalivyJsHost {

    /** Host services supplied by the Echo extension (settings, storage, logs). */
    public interface Host {
        String setting(String key);
        String storageGet(String key);
        void storageSet(String key, String value);
        void storageRemove(String key);
        void log(String line);
        String locale();
        boolean debug();
        boolean metered();
    }

    private static final int MAX_BODY_BYTES = 4 * 1024 * 1024;
    private static final String DEFAULT_UA =
            "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";

    private static final String BOOTSTRAP = """
            var __ncHooks = {};
            var __ncEvents = {};
            var __ncBridge = __ncJava;
            var __ncStringify = JSON.stringify;
            var __ncParse = JSON.parse;
            var myspoti = (function () {
              function response(raw) {
                var o = null;
                if (raw && typeof raw === 'object' && (typeof raw.status !== 'undefined' || typeof raw.error !== 'undefined')) {
                  o = raw;
                } else {
                  try { o = __ncParse(String(raw)); } catch (e) { o = { error: String(e) }; }
                }
                o = o || {};
                var status = Number(o.status || 0);
                var res = {
                  status: status,
                  statusCode: status,
                  ok: !o.error && status >= 200 && status < 300,
                  headers: o.headers || {},
                  body: o.body == null ? '' : o.body,
                  error: o.error || null,
                  cancelled: false
                };
                res.json = function () { return __ncParse(res.body); };
                return res;
              }
              function request(opts) {
                opts = opts || {};
                var headers = opts.headers || {};
                var body = opts.body;
                if (body === undefined || body === null) body = '';
                else if (typeof body !== 'string') body = __ncStringify(body);
                var raw = __ncBridge.request(
                  String(opts.method || 'GET').toUpperCase(),
                  String(opts.url || ''),
                  __ncStringify(headers),
                  body,
                  Number(opts.timeout || 15000),
                  opts.base64Range === true
                );
                return response(raw);
              }
              var http = {
                request: request,
                get: function (url, opts) {
                  opts = opts || {}; opts.url = url; opts.method = 'GET';
                  return request(opts);
                },
                post: function (url, body, opts) {
                  opts = opts || {}; opts.url = url; opts.method = 'POST';
                  if (opts.body === undefined) opts.body = body;
                  return request(opts);
                },
                all: function (requests) {
                  var out = [];
                  var parts = [];
                  try { parts = __ncParse(String(__ncBridge.all(__ncStringify(requests || [])))); }
                  catch (e) { parts = []; }
                  for (var i = 0; i < parts.length; i++) out.push(response(parts[i]));
                  return out;
                }
              };
              var settings = {
                get: function (key) {
                  var v = __ncBridge.setting(String(key));
                  if (v === null || v === undefined) return undefined;
                  return String(v);
                }
              };
              var storage = {
                get: function (key) {
                  var raw = __ncBridge.storageGet(String(key));
                  if (raw === null || raw === undefined || raw === '') return undefined;
                  try { return __ncParse(String(raw)); } catch (e) { return undefined; }
                },
                set: function (key, value) {
                  try { __ncBridge.storageSet(String(key), __ncStringify(value)); } catch (e) {}
                },
                remove: function (key) {
                  try { __ncBridge.storageRemove(String(key)); } catch (e) {}
                }
              };
              var util = {
                sha1: function (s) { return String(__ncBridge.sha1(String(s))); },
                sha256: function (s) { return String(__ncBridge.sha256(String(s))); },
                base64Encode: function (s) { return String(__ncBridge.base64Encode(String(s))); },
                hmacSha256: function (key, text) { return String(__ncBridge.hmacSha256(String(key), String(text))); },
                sleep: function (ms) { try { __ncBridge.sleep(Number(ms) || 0); } catch (e) {} }
              };
              var network = {
                get metered() { return __ncBridge.metered() === true; }
              };
              return {
                http: http,
                settings: settings,
                storage: storage,
                util: util,
                network: network,
                features: ['http.all'],
                locale: String(__ncBridge.locale()),
                debug: __ncBridge.debug() === true,
                log: function (m) { try { __ncBridge.log(String(m)); } catch (e) {} },
                on: function (name, fn) { __ncEvents[String(name)] = fn; },
                provide: function (name, fn) { __ncHooks[String(name)] = fn; }
              };
            })();
            """;

    private final Host host;
    private final String mainJs;
    private final Object lock = new Object();
    private Bridge bridge;
    private Scriptable scope;
    private boolean loaded;

    public NalivyJsHost(String mainJs, Host host) {
        this.mainJs = mainJs;
        this.host = host;
    }

    /** Calls the audio-source hook. Returns the answer as JSON, or null when not found. */
    public String audioSource(String trackJson) {
        return callHook("audio-source", trackJson);
    }

    /** Calls the download-source hook. Returns the file list as JSON, or null when not found. */
    public String downloadSource(String trackJson) {
        return callHook("download-source", trackJson);
    }

    /**
     * Asks main.js for the real track length of search-feed candidates: one YouTube Music
     * search, strict title and artist match, no audio probe. Returns {"durationsMs":[...]}.
     */
    public String ytDurations(String query, String candidatesJson, long budgetMs) {
        String arg = "{\"query\":" + MiniJson.quote(query == null ? "" : query)
                + ",\"candidates\":" + (candidatesJson == null || candidatesJson.trim().isEmpty() ? "[]" : candidatesJson)
                + ",\"budgetMs\":" + Math.max(1400L, Math.min(4000L, budgetMs)) + "}";
        return callHook("yt-durations", arg);
    }

    private void ensureLoaded(Context cx) {
        if (loaded) return;
        scope = cx.initStandardObjects();
        bridge = new Bridge(this);
        ScriptableObject.putProperty(scope, "__ncJava", Context.javaToJS(bridge, scope));
        cx.evaluateString(scope, BOOTSTRAP, "nalivy-bootstrap.js", 1, null);
        cx.evaluateString(scope, mainJs, "nalivy-core/main.js", 1, null);
        loaded = true;
    }

    private String callHook(String name, String argJson) {
        synchronized (lock) {
            Context cx = Context.enter();
            try {
                cx.setOptimizationLevel(-1);
                cx.setLanguageVersion(Context.VERSION_ES6);
                ensureLoaded(cx);
                Object hooks = ScriptableObject.getProperty(scope, "__ncHooks");
                if (!(hooks instanceof Scriptable)) return null;
                Object fn = ScriptableObject.getProperty((Scriptable) hooks, name);
                if (!(fn instanceof Function)) return null;
                Function parseFn = (Function) ScriptableObject.getProperty(scope, "__ncParse");
                Function stringifyFn = (Function) ScriptableObject.getProperty(scope, "__ncStringify");
                Object arg = parseFn.call(cx, scope, scope, new Object[]{argJson == null ? "{}" : argJson});
                Object result = ((Function) fn).call(cx, scope, scope, new Object[]{arg});
                Object out = stringifyFn.call(cx, scope, scope, new Object[]{result});
                if (out == null || out instanceof Undefined) return null;
                String text = Context.toString(out);
                return "null".equals(text) || "undefined".equals(text) ? null : text;
            } catch (Throwable t) {
                try {
                    host.log("[Nalivy Core] hook " + name + " failed: " + t);
                } catch (Throwable ignored) {
                }
                return null;
            } finally {
                Context.exit();
            }
        }
    }

    private static String sha(String algo, String text) {
        try {
            MessageDigest md = MessageDigest.getInstance(algo);
            byte[] digest = md.digest((text == null ? "" : text).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) sb.append(String.format("%02x", b & 0xff));
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    /** The object the JavaScript sees as __ncJava. */
    public static final class Bridge {
        private final NalivyJsHost owner;

        Bridge(NalivyJsHost owner) {
            this.owner = owner;
        }

        public String request(String method, String url, String headersJson, String body,
                              double timeoutMs, boolean base64Range) {
            String result = httpRequest(method, url, headersJson, body, timeoutMs, base64Range);
            if (owner.host.debug()) {
                String shortUrl = url == null ? "" : url.split("\\?")[0];
                int statusAt = result.indexOf("\"status\":");
                String head = statusAt >= 0 ? result.substring(statusAt, Math.min(result.length(), statusAt + 16)) : "?";
                owner.host.log("[HTTP] " + method + " " + shortUrl + " " + head + (result.contains("\"error\":") ? " ERR " + result : ""));
            }
            return result;
        }

        public String all(String requestsJson) {
            List<Object> items = MiniJson.array(MiniJson.parse(requestsJson));
            List<Callable<String>> tasks = new ArrayList<>();
            for (Object item : items) {
                final Map<String, Object> m = MiniJson.object(item);
                final String url = MiniJson.str(m, "url", "");
                final String method = MiniJson.str(m, "method", "GET");
                final Map<String, Object> headers = MiniJson.object(m.get("headers"));
                final Map<String, String> flatHeaders = new LinkedHashMap<>();
                for (Map.Entry<String, Object> e : headers.entrySet()) {
                    if (e.getValue() != null) flatHeaders.put(e.getKey(), String.valueOf(e.getValue()));
                }
                final String headersJson = MiniJson.mapToJson(flatHeaders);
                final String body = MiniJson.str(m, "body", "");
                final double timeout = MiniJson.num(m, "timeout", 15000);
                final boolean base64 = MiniJson.bool(m, "base64Range", false);
                tasks.add(() -> httpRequest(method, url, headersJson, body, timeout, base64));
            }
            List<String> results = new ArrayList<>();
            if (tasks.isEmpty()) return "[]";
            ExecutorService pool = Executors.newFixedThreadPool(Math.min(4, tasks.size()));
            try {
                List<Future<String>> futures = pool.invokeAll(tasks);
                for (Future<String> f : futures) {
                    try {
                        results.add(f.get());
                    } catch (Exception e) {
                        results.add(errorJson("parallel request failed: " + e));
                    }
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return "[]";
            } finally {
                pool.shutdownNow();
            }
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < results.size(); i++) {
                if (i > 0) sb.append(',');
                sb.append(MiniJson.quote(results.get(i)));
            }
            sb.append(']');
            return sb.toString();
        }

        public String storageGet(String key) {
            return owner.host.storageGet(key);
        }

        public void storageSet(String key, String json) {
            owner.host.storageSet(key, json);
        }

        public void storageRemove(String key) {
            owner.host.storageRemove(key);
        }

        public String setting(String key) {
            return owner.host.setting(key);
        }

        public void log(String line) {
            owner.host.log(line);
        }

        public String locale() {
            String value = owner.host.locale();
            return value == null ? "en" : value;
        }

        public boolean debug() {
            return owner.host.debug();
        }

        public boolean metered() {
            return owner.host.metered();
        }

        public String sha1(String text) {
            return sha("SHA-1", text);
        }

        public String sha256(String text) {
            return sha("SHA-256", text);
        }

        public String base64Encode(String text) {
            return base64((text == null ? "" : text).getBytes(StandardCharsets.UTF_8));
        }

        public String hmacSha256(String key, String text) {
            try {
                Mac mac = Mac.getInstance("HmacSHA256");
                mac.init(new SecretKeySpec((key == null ? "" : key).getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
                byte[] digest = mac.doFinal((text == null ? "" : text).getBytes(StandardCharsets.UTF_8));
                StringBuilder sb = new StringBuilder(digest.length * 2);
                for (byte b : digest) sb.append(String.format("%02x", b & 0xff));
                return sb.toString();
            } catch (Exception e) {
                return "";
            }
        }

        public void sleep(double ms) {
            long wait = Math.max(0, Math.min(60000, (long) ms));
            if (wait <= 0) return;
            try {
                Thread.sleep(wait);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }


    private static String joinValues(List<String> values) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < values.size(); i++) {
            if (i > 0) sb.append(", ");
            sb.append(values.get(i));
        }
        return sb.toString();
    }

    /** Minimal Base64 encoder (java.util.Base64 needs Android 8 / API 26). */
    private static String base64(byte[] data) {
        final char[] table = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();
        StringBuilder sb = new StringBuilder(((data.length + 2) / 3) * 4);
        for (int i = 0; i < data.length; i += 3) {
            int b0 = data[i] & 0xff;
            int b1 = i + 1 < data.length ? data[i + 1] & 0xff : 0;
            int b2 = i + 2 < data.length ? data[i + 2] & 0xff : 0;
            sb.append(table[b0 >> 2]);
            sb.append(table[((b0 & 3) << 4) | (b1 >> 4)]);
            sb.append(i + 1 < data.length ? table[((b1 & 15) << 2) | (b2 >> 6)] : '=');
            sb.append(i + 2 < data.length ? table[b2 & 63] : '=');
        }
        return sb.toString();
    }

    private static String errorJson(String message) {
        return "{\"status\":0,\"headers\":{},\"body\":\"\",\"error\":" + MiniJson.quote(message) + "}";
    }

    private static String httpRequest(String method, String url, String headersJson, String body,
                                      double timeoutMs, boolean base64Range) {
        String currentMethod = method == null || method.trim().isEmpty() ? "GET" : method.toUpperCase(Locale.ROOT);
        String currentUrl = url == null ? "" : url.trim();
        String currentBody = body == null ? "" : body;
        int timeout = (int) Math.max(500, Math.min(20000, timeoutMs <= 0 ? 15000 : timeoutMs));
        Map<String, String> headers = new LinkedHashMap<>();
        Map<String, Object> parsed = MiniJson.object(MiniJson.parse(headersJson));
        for (Map.Entry<String, Object> e : parsed.entrySet()) {
            if (e.getValue() != null && !e.getKey().trim().isEmpty()) {
                headers.put(e.getKey(), String.valueOf(e.getValue()));
            }
        }
        boolean hasUserAgent = false;
        boolean hasContentType = false;
        for (String key : headers.keySet()) {
            if (key.equalsIgnoreCase("user-agent")) hasUserAgent = true;
            if (key.equalsIgnoreCase("content-type")) hasContentType = true;
        }
        if (!hasUserAgent) headers.put("User-Agent", DEFAULT_UA);
        if (currentMethod.equals("POST") && !currentBody.isEmpty() && !hasContentType) {
            String trimmed = currentBody.trim();
            headers.put("Content-Type",
                    trimmed.startsWith("{") || trimmed.startsWith("[") ? "application/json" : "application/x-www-form-urlencoded");
        }
        try {
            {
                URL target = new URL(currentUrl);
                String protocol = target.getProtocol();
                if (!"http".equalsIgnoreCase(protocol) && !"https".equalsIgnoreCase(protocol)) {
                    return errorJson("unsupported scheme");
                }
                HttpURLConnection conn = (HttpURLConnection) target.openConnection();
                try {
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestMethod(currentMethod);
                    conn.setConnectTimeout(Math.min(timeout, 10000));
                    conn.setReadTimeout(timeout);
                    conn.setUseCaches(false);
                    for (Map.Entry<String, String> h : headers.entrySet()) {
                        conn.setRequestProperty(h.getKey(), h.getValue());
                    }
                    if (!currentBody.isEmpty() && (currentMethod.equals("POST") || currentMethod.equals("PUT")
                            || currentMethod.equals("PATCH") || currentMethod.equals("DELETE"))) {
                        byte[] bytes = currentBody.getBytes(StandardCharsets.UTF_8);
                        conn.setDoOutput(true);
                        conn.setFixedLengthStreamingMode(bytes.length);
                        try (OutputStream os = conn.getOutputStream()) {
                            os.write(bytes);
                        }
                    }
                    int status = conn.getResponseCode();
                    // Redirects are not followed: a 3xx answer keeps its Location header (Meting
                    // sends the CDN address there, googlevideo sends its hops) and no audio body
                    // is read into memory. Callers decide whether to follow.
                    InputStream stream = status >= 400 ? conn.getErrorStream()
                            : (status >= 300 ? null : conn.getInputStream());
                    byte[] bytes;
                    if (stream == null) {
                        bytes = new byte[0];
                    } else {
                        try (InputStream in = stream) {
                            ByteArrayOutputStream out = new ByteArrayOutputStream();
                            byte[] buf = new byte[8192];
                            int read;
                            int total = 0;
                            while ((read = in.read(buf)) != -1) {
                                int keep = Math.min(read, MAX_BODY_BYTES - total);
                                if (keep > 0) {
                                    out.write(buf, 0, keep);
                                    total += keep;
                                }
                                if (total >= MAX_BODY_BYTES) break;
                            }
                            bytes = out.toByteArray();
                        }
                    }
                    Map<String, String> responseHeaders = new LinkedHashMap<>();
                    Map<String, List<String>> fields = conn.getHeaderFields();
                    if (fields != null) {
                        for (Map.Entry<String, List<String>> e : fields.entrySet()) {
                            if (e.getKey() == null || e.getValue() == null) continue;
                            String value = e.getValue().size() == 1 ? e.getValue().get(0) : joinValues(e.getValue());
                            responseHeaders.put(e.getKey().toLowerCase(Locale.ROOT), value);
                        }
                    }
                    String bodyText = base64Range
                            ? base64(bytes)
                            : new String(bytes, StandardCharsets.UTF_8);
                    StringBuilder sb = new StringBuilder();
                    sb.append("{\"status\":").append(status)
                            .append(",\"headers\":").append(MiniJson.mapToJson(responseHeaders))
                            .append(",\"body\":").append(MiniJson.quote(bodyText)).append('}');
                    return sb.toString();
                } finally {
                    conn.disconnect();
                }
            }
        } catch (Throwable t) {
            return errorJson(String.valueOf(t));
        }
    }
}
