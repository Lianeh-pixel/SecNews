// Passt das von Capacitor erzeugte Android-Projekt an: Symbole, Startbild, Farben,
// tägliche Mitteilung (Wecker → Lage laden → Kurzfassung zeigen), Version, Signatur.
const fs = require("fs"), path = require("path");
const app = path.join(__dirname, "..", "android", "app"), res = path.join(app, "src", "main", "res");
const rd = f => fs.readFileSync(f, "utf8"), wr = (f, s) => fs.writeFileSync(f, s);
const BG = "#1f2b2d";
const DATA = (rd(path.join(__dirname, "..", "config.js")).match(/CL_DATA\s*=\s*"([^"]+)"/) || [])[1];
if (!DATA) throw new Error("CL_DATA fehlt in config.js");

// Symbole und Mitteilungs-Symbol
fs.cpSync(path.join(__dirname, "res"), res, { recursive: true });
fs.rmSync(path.join(res, "drawable-v24", "ic_launcher_foreground.xml"), { force: true });
fs.rmSync(path.join(res, "drawable", "ic_launcher_background.xml"), { force: true });

// Startbild
for (const d of fs.readdirSync(res)) fs.rmSync(path.join(res, d, "splash.png"), { force: true });
wr(path.join(res, "drawable", "splash.xml"), `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item><color android:color="${BG}"/></item>
  <item android:gravity="center" android:width="120dp" android:height="120dp" android:drawable="@drawable/splash_icon"/>
</layer-list>
`);
let st = rd(path.join(res, "values", "styles.xml"));
st = st.replace('<item name="android:background">@drawable/splash</item>',
  `<item name="android:background">@drawable/splash</item>\n        <item name="windowSplashScreenBackground">${BG}</item>\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>`);
st = st.replace('<item name="android:background">@null</item>',
  `<item name="android:background">@null</item>\n        <item name="android:statusBarColor">@android:color/transparent</item>\n        <item name="android:navigationBarColor">${BG}</item>\n        <item name="android:windowBackground">@color/cl_bg</item>`);
wr(path.join(res, "values", "styles.xml"), st);
wr(path.join(res, "values", "cl_colors.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="cl_bg">${BG}</color></resources>\n`);

const pkg = path.join(app, "src", "main", "java", "de", "lianeh", "secnews");
fs.mkdirSync(pkg, { recursive: true });

// App-Seite: Statusleiste durchsichtig (Schimmer reicht bis oben), Brücke für Einstellungen
wr(path.join(pkg, "MainActivity.java"), `package de.lianeh.secnews;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        final float dens = getResources().getDisplayMetrics().density;
        int id = getResources().getIdentifier("status_bar_height", "dimen", "android");
        final int px = id > 0 ? getResources().getDimensionPixelSize(id) : 0;
        final MainActivity self = this;
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @JavascriptInterface public int top() { return Math.round(px / dens); }
            @JavascriptInterface public String getTime() { return Lage.time(self); }
            @JavascriptInterface public boolean getOn() { return Lage.on(self); }
            @JavascriptInterface public void setTime(String t) { Lage.setTime(self, t); }
            @JavascriptInterface public void setOn(boolean on) { Lage.setOn(self, on); }
            @JavascriptInterface public void test() { Lage.fetchAndNotify(self, 0, true); }
            @JavascriptInterface public void open(String url) {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { self.startActivity(i); } catch (Exception e) {}
            }
        }, "CLNative");
        Lage.channel(this);
        Lage.schedule(this);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{ Manifest.permission.POST_NOTIFICATIONS }, 1);
    }
}
`);

// Wecker, Laden, Mitteilung
wr(path.join(pkg, "Lage.java"), `package de.lianeh.secnews;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

public class Lage {
    static final String DATA = "${DATA}";
    static final String CH = "lage";
    static final int MAX_TRIES = 8;          // 8 × 20 Min.: wartet bis zu 2,5 Std. auf die neue Lage

    static SharedPreferences p(Context c) { return c.getSharedPreferences("secnews", Context.MODE_PRIVATE); }
    static String time(Context c) { return p(c).getString("time", "09:00"); }
    static boolean on(Context c) { return p(c).getBoolean("on", true); }
    static void setTime(Context c, String t) { if (t != null && t.matches("\\\\d{1,2}:\\\\d{2}")) { p(c).edit().putString("time", t).commit(); schedule(c); } }
    static void setOn(Context c, boolean on) { p(c).edit().putBoolean("on", on).commit(); schedule(c); }

    static void channel(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, "Tägliche Lage", NotificationManager.IMPORTANCE_DEFAULT);
            c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
    }

    static PendingIntent alarm(Context c, int tries) {
        Intent i = new Intent(c, LageReceiver.class).putExtra("tries", tries);
        return PendingIntent.getBroadcast(c, tries == 0 ? 1 : 2, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void at(Context c, long when, PendingIntent pi) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
            else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
        } catch (SecurityException e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi); }
    }

    // nächsten täglichen Termin planen (oder abbestellen)
    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = alarm(c, 0);
        am.cancel(pi);
        if (!on(c)) return;
        String[] t = time(c).split(":");
        Calendar k = Calendar.getInstance();
        k.set(Calendar.HOUR_OF_DAY, Integer.parseInt(t[0])); k.set(Calendar.MINUTE, Integer.parseInt(t[1]));
        k.set(Calendar.SECOND, 0); k.set(Calendar.MILLISECOND, 0);
        if (k.getTimeInMillis() <= System.currentTimeMillis() + 1000) k.add(Calendar.DAY_OF_MONTH, 1);
        at(c, k.getTimeInMillis(), pi);
    }

    static String get(String url) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url + "?t=" + System.currentTimeMillis()).openConnection();
        h.setConnectTimeout(15000); h.setReadTimeout(15000); h.setUseCaches(false);
        try (InputStream in = h.getInputStream()) {
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            return o.toString("UTF-8");
        } finally { h.disconnect(); }
    }

    // Lage laden und als Mitteilung zeigen. Ist die heutige noch nicht da, später erneut versuchen.
    static void fetchAndNotify(final Context c, final int tries, final boolean test) {
        new Thread(() -> {
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.GERMANY).format(new Date());
            JSONObject j = null;
            try { j = new JSONObject(get(DATA + "latest.json")); } catch (Exception e) {}
            boolean fresh = j != null && today.equals(j.optString("datum"));
            if (!fresh && !test && tries < MAX_TRIES) { at(c, System.currentTimeMillis() + 20 * 60000L, alarm(c, tries + 1)); return; }
            if (j == null) return;
            if (!test && today.equals(p(c).getString("shown", ""))) return;
            show(c, j);
            if (!test && fresh) p(c).edit().putString("shown", today).commit();
        }).start();
    }

    static void show(Context c, JSONObject j) {
        channel(c);
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 3, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String kurz = j.optString("kurz");
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH)
            .setSmallIcon(R.drawable.ic_stat_lage)
            .setColor(0xFF1B8C91)
            .setContentTitle(j.optString("thema", "SecNews"))
            .setContentText(kurz)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(kurz))
            .setContentIntent(pi)
            .setAutoCancel(true);
        try { NotificationManagerCompat.from(c).notify(7, b.build()); } catch (SecurityException e) {}
    }
}
`);

wr(path.join(pkg, "LageReceiver.java"), `package de.lianeh.secnews;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class LageReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a) || "android.intent.action.TIME_SET".equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) {
            Lage.schedule(c);
            return;
        }
        int tries = i.getIntExtra("tries", 0);
        if (tries == 0) Lage.schedule(c);   // gleich den nächsten Tag planen
        final PendingResult r = goAsync();
        Lage.fetchAndNotify(c.getApplicationContext(), tries, false);
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(r::finish, 25000);
    }
}
`);

// Rechte und Empfänger
const mf = path.join(app, "src", "main", "AndroidManifest.xml");
let m = rd(mf);
if (!m.includes("USE_EXACT_ALARM")) m = m.replace('<uses-permission android:name="android.permission.INTERNET" />',
  `<uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.USE_EXACT_ALARM" />
    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />`);
if (!m.includes("LageReceiver")) m = m.replace("</application>", `    <receiver android:name=".LageReceiver" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
            </intent-filter>
        </receiver>
    </application>`);
wr(mf, m);

// Version und Signatur
const bg = path.join(app, "build.gradle");
let g = rd(bg);
const run = parseInt(process.env.BUILD_NUMBER || "1", 10);
g = g.replace(/versionCode \d+/, "versionCode " + run).replace(/versionName "[^"]*"/, `versionName "1.${run}"`);
g = g.replace("    buildTypes {", `    signingConfigs {
        release {
            storeFile file(System.getenv("CL_KEYSTORE") ?: "secnews.jks")
            storePassword System.getenv("CL_KEY_PASS")
            keyAlias "secnews"
            keyPassword System.getenv("CL_KEY_PASS")
        }
    }
    buildTypes {`).replace("            minifyEnabled false", "            minifyEnabled false\n            signingConfig signingConfigs.release");
wr(bg, g);
console.log("Android-Projekt angepasst, Version 1." + run);
