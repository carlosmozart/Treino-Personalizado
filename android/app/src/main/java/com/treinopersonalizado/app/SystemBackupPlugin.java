package com.treinopersonalizado.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** A resposta da pessoa sobre o backup do Android na conta Google (ver SystemBackupAgent). */
@CapacitorPlugin(name = "SystemBackup")
public class SystemBackupPlugin extends Plugin {
    @PluginMethod
    public void get(PluginCall call) {
        Boolean choice = SystemBackupAgent.choice(getContext());
        JSObject result = new JSObject();
        result.put("answered", choice != null);
        result.put("allowed", Boolean.TRUE.equals(choice));
        call.resolve(result);
    }

    @PluginMethod
    public void set(PluginCall call) {
        Boolean allowed = call.getBoolean("allowed");
        if (allowed == null) {
            call.reject("Falta a resposta.", "BAD_CONTENT");
        } else if (SystemBackupAgent.setChoice(getContext(), allowed)) {
            call.resolve();
        } else {
            call.reject("Não foi possível guardar a resposta.", "WRITE_FAILED");
        }
    }
}
