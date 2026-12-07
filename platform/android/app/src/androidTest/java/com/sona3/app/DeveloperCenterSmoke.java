package com.sona3.app;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.webkit.WebViewCompat;
import java.util.Collections;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

public final class DeveloperCenterSmoke extends Instrumentation {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String TOKEN = "sona3-instrumentation-owner";
    private static final String FIXTURE = """
        (() => {
          if (!location.pathname.startsWith('/developer-center/')) return;
          const owner = !location.search.includes('fixtureDenied=1');
          const originalFetch = window.fetch.bind(window);
          const json = (body, status=200) => Promise.resolve(new Response(JSON.stringify(body), {status}));
          window.fetch = (request, options) => {
            const url = new URL(typeof request === 'string' ? request : request.url, location.href);
            if (url.origin === location.origin) return originalFetch(request, options);
            if (!url.hostname.endsWith('.supabase.co')) return json({}, 503);
            if (new Headers(options?.headers).get('Authorization') !== 'Bearer sona3-instrumentation-owner') {
              return json({message: 'Missing synthetic owner token'}, 401);
            }
            if (url.pathname === '/auth/v1/user') return json({id:'test-owner'});
            if (url.pathname.startsWith('/rest/v1/rpc/current_app_context')) {
              return json({
                profile:{id:'test-owner',username:'Test owner',role_code:'super_admin',is_active:true},
                permissions:{canManageSystem:owner}
              });
            }
            return json([]);
          };
        })();
        """;

    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        start();
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            SessionVault vault = new SessionVault(getTargetContext());
            String session = "{\"access_token\":\"" + TOKEN + "\",\"expires_at\":4102444800}";
            vault.write(session);
            Intent intent = new Intent(Intent.ACTION_MAIN)
                .setClassName(getTargetContext().getPackageName(), "com.sona3.app.MainActivity")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            Activity activity = startActivitySync(intent);
            AtomicReference<WebView> found = new AtomicReference<>();
            runOnMainSync(() -> found.set(findWebView(activity.findViewById(android.R.id.content))));
            WebView web = found.get();
            if (web == null) throw new AssertionError("Application WebView unavailable");
            runOnMainSync(() -> WebViewCompat.addDocumentStartJavaScript(web, FIXTURE, Collections.singleton(ORIGIN)));
            await(web, "typeof openDeveloperCenter === 'function' && !!window.Sona3Platform?.sessionStorage");

            evaluate(web, "window.currentUser={id:'test-owner',username:'Test owner',roleCode:'super_admin'};openDeveloperCenter()");
            await(web, "location.pathname==='/developer-center/index.html' && window.__SONA3_DEV_OWNER_VERIFIED__===true"
                + " && document.querySelectorAll('.soc2-nav-btn').length===8");
            await(web, "localStorage.getItem('sona3_v067_supabase_session')===null"
                + " && window.__sona3DeveloperSession===undefined && window.__sona3NativeStart===undefined");

            evaluate(web, "exitSystemAdminMode();document.querySelector('.soc-confirm-ok').click()");
            await(web, "location.pathname==='/' && !!window.Sona3Platform?.sessionStorage.get()");
            if (!session.equals(vault.read())) throw new AssertionError("Returning home changed the native session");

            evaluate(web, "location.assign('/developer-center/index.html?fixtureDenied=1')");
            await(web, "location.search.includes('fixtureDenied=1') && window.__SONA3_DEV_OWNER_VERIFIED__===false"
                + " && document.getElementById('loginError')?.textContent.includes('لمالك النظام فقط')");
            result.putString("stream", "\nPASS: Android Developer Center owner entry, eight sections, exit, session retained and unauthorized access denied.\n");
            finish(Activity.RESULT_OK, result);
        } catch (Exception | AssertionError error) {
            result.putString("stream", "\nFAIL: " + error.getMessage() + "\n");
            finish(Activity.RESULT_CANCELED, result);
        }
    }

    private static WebView findWebView(View view) {
        if (view instanceof WebView) return (WebView) view;
        if (view instanceof ViewGroup group) {
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView found = findWebView(group.getChildAt(i));
                if (found != null) return found;
            }
        }
        return null;
    }

    private String evaluate(WebView web, String script) throws InterruptedException {
        CountDownLatch completed = new CountDownLatch(1);
        AtomicReference<String> value = new AtomicReference<>();
        runOnMainSync(() -> web.evaluateJavascript(script, result -> {
            value.set(result);
            completed.countDown();
        }));
        if (!completed.await(5, TimeUnit.SECONDS)) throw new AssertionError("WebView JavaScript timed out");
        return value.get();
    }

    private void await(WebView web, String expression) throws InterruptedException {
        long deadline = SystemClock.elapsedRealtime() + 15_000;
        while (SystemClock.elapsedRealtime() < deadline) {
            if ("true".equals(evaluate(web, expression))) return;
            SystemClock.sleep(150);
        }
        throw new AssertionError("WebView check timed out: " + expression);
    }
}
