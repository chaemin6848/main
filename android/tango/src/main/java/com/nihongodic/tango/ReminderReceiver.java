package com.nihongodic.tango;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 복습 알림 시각이 되면 알림을 띄우고, 재부팅·시간 변경·앱 업데이트 뒤에는 예약을 다시 건다 */
public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (Reminder.ACTION_FIRE.equals(i.getAction())) Reminder.fire(c);
        else Reminder.schedule(c);
    }
}
