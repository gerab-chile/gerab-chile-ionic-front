package cl.gerab.app;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.RemoteMessage;

import io.capawesome.capacitorjs.plugins.firebase.messaging.MessagingService;

/**
 * Recibe los push de Firebase (reemplaza al servicio del plugin en el manifiesto). Siempre se los pasa al plugin, para
 * que la web los reciba con la app abierta; con la app en segundo plano o cerrada, arma la notificación de alarma
 * (`AlarmNotifications`), porque el backend manda solo datos y nadie más la mostraría.
 */
public class GerabMessagingService extends MessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        if (!MainActivity.isInForeground()) AlarmNotifications.show(getApplicationContext(), remoteMessage.getData());
    }
}
