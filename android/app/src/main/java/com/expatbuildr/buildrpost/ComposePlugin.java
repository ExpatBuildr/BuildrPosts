package com.expatbuildr.buildrpost;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Opens a social app's new-post screen with the text filled in. It never publishes anything itself. */
@CapacitorPlugin(name = "Compose")
public class ComposePlugin extends Plugin {

    @PluginMethod
    public void open(PluginCall call) {
        String text = call.getString("text", "");
        String web = call.getString("web", "");
        boolean app = true;
        switch (call.getString("network", "")) {
            case "threads":
                app = share("com.instagram.barcelona", "ShareHandlerActivity", text);
                break;
            case "x":
                app = share("com.twitter.android", "ComposerActivity", text);
                break;
            case "linkedin":
                app = share("com.linkedin.android", "SharingDeepLinkActivity", text);
                break;
            case "facebook":
                app = share("com.facebook.katana", "ImplicitShareIntentHandlerDefaultAlias", text);
                break;
            case "bluesky":
                app = start(new Intent(Intent.ACTION_VIEW, Uri.parse("bluesky://intent/compose?text=" + Uri.encode(text))));
                break;
            default:
                call.reject("Unknown network");
                return;
        }
        if (!app && !start(new Intent(Intent.ACTION_VIEW, Uri.parse(web)))) {
            call.reject("That app isn't installed, and no browser could open it.");
            return;
        }
        call.resolve(new JSObject().put("app", app));
    }

    /** Apps offer several share targets (post, message, story). Pick the post composer; if it was renamed, let Android ask. */
    private boolean share(String packageName, String composer, String text) {
        Intent intent = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text).setPackage(packageName);
        PackageManager packages = getContext().getPackageManager();
        for (ResolveInfo found : packages.queryIntentActivities(intent, 0)) {
            if (found.activityInfo.name.endsWith(composer)) {
                Intent direct = new Intent(intent).setClassName(packageName, found.activityInfo.name);
                if (start(direct)) return true;
            }
        }
        return start(intent);
    }

    private boolean start(Intent intent) {
        try {
            // A task of its own, so Back and Recents still lead to BuildrPost.
            getContext().startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }
}
