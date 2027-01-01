package com.cricsplit.sender;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.widget.TextView;
import java.io.InputStream;
import java.io.OutputStream;

/** mode "plain": shares and forgets. mode "result": waits for an answer, as some payment apps do. */
public class Main extends Activity {
  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    TextView t = new TextView(this);
    t.setText("Sender screen");
    t.setPadding(80, 400, 80, 80);
    setContentView(t);
    String mode = getIntent().getStringExtra("mode");
    if (saved != null || mode == null) return;
    try {
      ContentValues v = new ContentValues();
      v.put(MediaStore.Images.Media.DISPLAY_NAME, "receipt-" + System.currentTimeMillis() + ".png");
      v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
      Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
      try (InputStream in = getAssets().open("receipt.png"); OutputStream out = getContentResolver().openOutputStream(uri)) {
        byte[] b = new byte[8192];
        for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
      }
      Intent s = new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri);
      s.setClipData(ClipData.newRawUri(null, uri));
      s.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      s.setClassName("com.cricsplit.app.beta", "com.cricsplit.sharedpicture.ShareActivity");
      if (mode.equals("result")) startActivityForResult(s, 1);
      else startActivity(s);
    } catch (Exception e) {
      t.setText("Sender failed: " + e);
    }
  }
}
