package com.nihongodic.jeildang;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Build;
import android.widget.TextView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;

/**
 * 오류 기록. 앱이 꺼지거나(App 의 기본 처리기) 일부 기능이 실패하면 files/crash.txt 에 남기고,
 * 다음에 앱을 열 때 창으로 보여 준다(복사해서 운영자에게 보낼 수 있게). 한 번 보여 주면 지운다.
 */
final class CrashLog {
    static final String FILE = "crash.txt";

    static void save(Context c, String where, Throwable e) {
        try {
            StringWriter sw = new StringWriter();
            sw.append("앱 ").append(BuildConfig.VERSION_NAME).append(" (").append(String.valueOf(BuildConfig.VERSION_CODE)).append(") / Android ")
              .append(Build.VERSION.RELEASE).append(" (API ").append(String.valueOf(Build.VERSION.SDK_INT)).append(") / ")
              .append(Build.MANUFACTURER).append(' ').append(Build.MODEL).append(" / ").append(where).append('\n');
            e.printStackTrace(new PrintWriter(sw));
            try (FileOutputStream o = new FileOutputStream(new File(c.getFilesDir(), FILE), true)) {
                o.write((sw + "\n").getBytes(StandardCharsets.UTF_8));
            }
        } catch (Throwable ignored) {}
    }

    static void showIfAny(Activity a) {
        try {
            File f = new File(a.getFilesDir(), FILE);
            if (!f.exists()) return;
            byte[] b = new byte[(int) Math.min(f.length(), 20000)];
            try (java.io.FileInputStream in = new java.io.FileInputStream(f)) { int n = in.read(b); if (n < 0) n = 0; b = java.util.Arrays.copyOf(b, n); }
            f.delete();
            String text = new String(b, StandardCharsets.UTF_8);
            TextView t = new TextView(a);
            t.setText(text); t.setTextSize(11); t.setTextIsSelectable(true);
            int pad = (int) (16 * a.getResources().getDisplayMetrics().density); t.setPadding(pad, pad, pad, pad);
            android.widget.ScrollView sv = new android.widget.ScrollView(a); sv.addView(t);
            new AlertDialog.Builder(a, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("지난번에 생긴 오류")
                .setView(sv)
                .setPositiveButton("복사", (d, w) -> {
                    ClipboardManager cm = (ClipboardManager) a.getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("제1당 오류", text));
                })
                .setNegativeButton("닫기", null)
                .show();
        } catch (Throwable ignored) {}
    }

    private CrashLog() {}
}
