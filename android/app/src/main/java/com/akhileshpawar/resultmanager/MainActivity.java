package com.akhileshpawar.resultmanager;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // our small native plugin for printing result sheets / report cards
        registerPlugin(PrinterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
