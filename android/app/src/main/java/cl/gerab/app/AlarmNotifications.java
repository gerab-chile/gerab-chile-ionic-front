package cl.gerab.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import java.util.Map;

/**
 * Notificaciones de alarma de Android (contrato 08 · T-041). El backend manda solo datos con prioridad alta y la app
 * arma la notificación: la alarma, a pantalla completa en el canal de su tono, con el sonido repetido hasta abrirla;
 * una alarma 0-8, el preaviso y su cancelación, en «Avisos». Al tocarla se abre la app en la alarma: el intent lleva
 * los datos y `google.message_id`, así el plugin de Firebase avisa a la web (`notificationActionPerformed`).
 */
final class AlarmNotifications {

    private static final String AVISOS = "gerab_avisos";
    /** Contrato 52: la alerta forestal suena distinta del MAYDAY (tono de dos pitidos, en su propio canal). */
    private static final String FORESTAL = "gerab_alerta_forestal";
    /** Un canal por tono: en Android el sonido es del canal y no se cambia después de crearlo. */
    private static final String[][] TONES = {
        {"SIREN", "gerab_alarma_sirena", "Alarma · riesgo vital", "alarm_siren"},
        {"TRIPLE", "gerab_alarma_alta", "Alarma · prioridad alta", "alarm_triple"},
        {"DOUBLE", "gerab_alarma_media", "Alarma · prioridad media", "alarm_double"},
        {"CHIME", "gerab_alarma_baja", "Alarma · prioridad baja", "alarm_chime"},
    };

    private AlarmNotifications() {}

    static void show(Context context, Map<String, String> data) {
        String type = data.get("type");
        if (type == null) return;
        createChannels(context);
        switch (type) {
            case "INCIDENT_ALERT":
                alert(context, data);
                break;
            case "PRE_ALERT":
                notice(context, data, data.get("preAlertId"), title("Posible salida", data), joined(data.get("address"), "Prepárate"), true);
                break;
            case "PRE_ALERT_CANCELLED":
                notice(context, data, data.get("preAlertId"), "Preaviso cancelado", "No hay salida por ahora", false);
                break;
            case "GENERAL_CALL":
                generalCall(context, data);
                break;
            case "TEST_ALARM":
                // Contrato 67: la alarma de prueba de la puesta en marcha suena como una alarma, a pantalla completa,
                // con el tono por defecto (no trae clave ni prioridad). Al tocarla se abre la alarma en modo prueba.
                fullScreen(context, data, "PRUEBA · Alarma de prueba de GERAB", "test-alarm:" + data.get("alertId"), toneFor(data)[1]);
                break;
            case "WILDFIRE_ALERT":
                // Contrato 52: cambio de viento o ruta de escape en riesgo, a pantalla completa hasta abrirla.
                fullScreen(context, data, "Alerta forestal", "wildfire:" + data.get("alertId"), FORESTAL);
                break;
            case "MAYDAY":
                // Contrato 36: el MAYDAY declarado suena como una alarma de riesgo vital, a pantalla completa.
                if ("DECLARED".equals(data.get("kind"))) mayday(context, data);
                else {
                    if ("RESOLVED".equals(data.get("kind"))) NotificationManagerCompat.from(context).cancel("mayday:" + data.get("maydayId"), 1);
                    String text = data.get("title");
                    if (text != null) notice(context, data, "mayday-" + data.get("kind") + ":" + data.get("maydayId"), text, String.valueOf(data.get("body")), true);
                }
                break;
            default:
                // Contrato 35 (PERSONNEL) y los que vengan con su texto: un aviso normal que abre la app.
                String title = data.get("title");
                String body = data.get("body");
                if (title != null && body != null) notice(context, data, key(data), title, body, true);
                break;
        }
    }

    /** El id del aviso: la alarma, el preaviso, el MAYDAY o, en los demás, `refId`. */
    private static String key(Map<String, String> data) {
        if (data.get("alertId") != null) return data.get("alertId");
        if (data.get("preAlertId") != null) return data.get("preAlertId");
        if (data.get("maydayId") != null) return data.get("maydayId") + ":" + data.get("kind");
        if (data.get("refId") != null) return data.get("refId");
        // Contrato 38: un aviso de relevo por equipo (o por grupo de personas) en cada búsqueda.
        return data.get("type") + ":" + data.get("incidentId") + ":" + (data.get("teamId") != null ? data.get("teamId") : data.get("personIds"));
    }

    private static void alert(Context context, Map<String, String> data) {
        boolean silent = "true".equals(data.get("silent"));
        String title = silent ? title("Alarma (estás 0-8)", data) : title("ALARMA", data);
        String body = joined(data.get("address"), "Despacho " + data.get("companyNumber") + "ª Cía" + vehicles(data.get("vehicles")));
        if (silent) {
            notice(context, data, data.get("alertId"), title, body, false);
            return;
        }
        String[] tone = toneFor(data);
        PendingIntent open = openIntent(context, data);
        Notification notification = new NotificationCompat.Builder(context, tone[1])
            .setSmallIcon(R.drawable.ic_stat_alarm)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(open)
            // Pantalla completa con el teléfono bloqueado (permiso USE_FULL_SCREEN_INTENT).
            .setFullScreenIntent(open, true)
            .setAutoCancel(true)
            .setTimeoutAfter(10 * 60 * 1000L)
            .build();
        // El sonido se repite hasta que la persona abra o descarte la alarma.
        notification.flags |= Notification.FLAG_INSISTENT;
        post(context, data.get("alertId"), notification);
    }

    /** MAYDAY: canal de la sirena, a pantalla completa y con el sonido repetido hasta abrirlo. */
    private static void mayday(Context context, Map<String, String> data) {
        fullScreen(context, data, "MAYDAY · bombero en peligro", "mayday:" + data.get("maydayId"), TONES[0][1]);
    }

    /** Contrato 40: el llamado general suena como una alarma, a pantalla completa, hasta tocarlo. */
    private static void generalCall(Context context, Map<String, String> data) {
        fullScreen(context, data, "Llamado general", "general-call:" + data.get("generalCallId"), TONES[0][1]);
    }

    private static void fullScreen(Context context, Map<String, String> data, String fallbackTitle, String tag, String channelId) {
        String title = data.get("title") != null ? data.get("title") : fallbackTitle;
        String body = String.valueOf(data.get("body") != null ? data.get("body") : "");
        PendingIntent open = openIntent(context, data);
        Notification notification = new NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_stat_alarm)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(open)
            .setFullScreenIntent(open, true)
            .setAutoCancel(true)
            .setTimeoutAfter(10 * 60 * 1000L)
            .build();
        notification.flags |= Notification.FLAG_INSISTENT;
        post(context, tag, notification);
    }

    private static void notice(Context context, Map<String, String> data, String tag, String title, String body, boolean open) {
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, AVISOS)
            .setSmallIcon(R.drawable.ic_stat_alarm)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setTimeoutAfter(10 * 60 * 1000L);
        if (open) builder.setContentIntent(openIntent(context, data));
        post(context, tag, builder.build());
    }

    private static void post(Context context, String tag, Notification notification) {
        try {
            NotificationManagerCompat.from(context).notify(tag, 1, notification);
        } catch (SecurityException ignored) {
            // Sin permiso de notificaciones (Android 13+): no se muestra; la app la pide al iniciar sesión.
        }
    }

    /** El tono que manda el backend (`alarmTone`) o el de la prioridad, como en la web. */
    private static String[] toneFor(Map<String, String> data) {
        String tone = data.get("alarmTone");
        if (tone == null || tone.isEmpty()) {
            String priority = data.get("priority");
            tone = "LIFE_THREAT".equals(priority) ? "SIREN" : "HIGH".equals(priority) ? "TRIPLE" : "LOW".equals(priority) ? "CHIME" : "DOUBLE";
        }
        for (String[] candidate : TONES) if (candidate[0].equals(tone)) return candidate;
        return TONES[0];
    }

    private static PendingIntent openIntent(Context context, Map<String, String> data) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Bundle extras = new Bundle();
        for (Map.Entry<String, String> entry : data.entrySet()) extras.putString(entry.getKey(), entry.getValue());
        // El plugin de Firebase reconoce el toque por esta clave y lo pasa a la web.
        extras.putString("google.message_id", "gerab-" + key(data));
        intent.putExtras(extras);
        int code = key(data).hashCode();
        return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void createChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        AudioAttributes alarm = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        for (String[] tone : TONES) {
            NotificationChannel channel = new NotificationChannel(tone[1], tone[2], NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Alarmas de emergencias de tu compañía.");
            channel.setSound(Uri.parse("android.resource://" + context.getPackageName() + "/raw/" + tone[3]), alarm);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] {0, 500, 100, 500, 100, 500});
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            channel.setBypassDnd(true);
            manager.createNotificationChannel(channel);
        }
        NotificationChannel forestal = new NotificationChannel(FORESTAL, "Alerta forestal", NotificationManager.IMPORTANCE_HIGH);
        forestal.setDescription("Cambio de viento y rutas de escape en riesgo en un incendio forestal.");
        forestal.setSound(Uri.parse("android.resource://" + context.getPackageName() + "/raw/alarm_double"), alarm);
        forestal.enableVibration(true);
        forestal.setVibrationPattern(new long[] {0, 300, 150, 300, 600, 300, 150, 300});
        forestal.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        forestal.setBypassDnd(true);
        manager.createNotificationChannel(forestal);
        NotificationChannel avisos = new NotificationChannel(AVISOS, "Avisos", NotificationManager.IMPORTANCE_HIGH);
        avisos.setDescription("Preavisos y alarmas mientras estás 0-8.");
        manager.createNotificationChannel(avisos);
    }

    private static String title(String prefix, Map<String, String> data) {
        String type = joined(data.get("code"), data.get("name"));
        if (type.isEmpty() && data.get("number") != null) type = "Emergencia N° " + data.get("number");
        return type.isEmpty() ? prefix : prefix + " · " + type;
    }

    private static String vehicles(String vehicles) {
        return vehicles == null || vehicles.isEmpty() ? "" : ": " + vehicles;
    }

    private static String joined(String first, String second) {
        StringBuilder text = new StringBuilder();
        if (first != null && !first.isEmpty()) text.append(first);
        if (second != null && !second.isEmpty()) text.append(text.length() > 0 ? " · " : "").append(second);
        return text.toString();
    }
}
