package cl.gerab.app;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Modo kiosko de la tablet del carro (T-045): Lock Task de Android.
 *
 * Con la app como propietaria del equipo (provista con
 * `adb shell dpm set-device-owner cl.gerab.app/.KioskAdminReceiver`), la pantalla queda solo en GERAB y no se puede
 * salir sin la administración. Sin eso, Android usa la fijación de pantalla: pide confirmar y se sale manteniendo
 * presionados «atrás» y «recientes».
 */
@CapacitorPlugin(name = "Kiosk")
public class KioskPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(state());
    }

    @PluginMethod
    public void lock(PluginCall call) {
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            try {
                allowLockTaskIfOwner();
                activity.startLockTask();
                call.resolve(state());
            } catch (Exception error) {
                call.reject("No se pudo fijar la pantalla", "KIOSK_LOCK_FAILED", error);
            }
        });
    }

    @PluginMethod
    public void unlock(PluginCall call) {
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            try {
                activity.stopLockTask();
                call.resolve(state());
            } catch (Exception error) {
                call.reject("No se pudo soltar la pantalla", "KIOSK_UNLOCK_FAILED", error);
            }
        });
    }

    /** Como propietaria del equipo, la app se autoriza a sí misma para el Lock Task completo (sin confirmar). */
    private void allowLockTaskIfOwner() {
        DevicePolicyManager policy = (DevicePolicyManager) getContext().getSystemService(Context.DEVICE_POLICY_SERVICE);
        if (policy == null || !policy.isDeviceOwnerApp(getContext().getPackageName())) return;
        ComponentName admin = new ComponentName(getContext(), KioskAdminReceiver.class);
        policy.setLockTaskPackages(admin, new String[] { getContext().getPackageName() });
    }

    private JSObject state() {
        ActivityManager manager = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        DevicePolicyManager policy = (DevicePolicyManager) getContext().getSystemService(Context.DEVICE_POLICY_SERVICE);
        JSObject result = new JSObject();
        result.put("supported", true);
        result.put("locked", manager != null && manager.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE);
        result.put("deviceOwner", policy != null && policy.isDeviceOwnerApp(getContext().getPackageName()));
        return result;
    }
}
