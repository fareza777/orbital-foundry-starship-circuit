package com.f7developer.orbitalfoundry;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Dismiss Android 12+ static system splash immediately so our bespoke Dual Sequential Splash runs cleanly
        SplashScreen.installSplashScreen(this);
        registerPlugin(F7NativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
