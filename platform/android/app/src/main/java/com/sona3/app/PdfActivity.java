package com.sona3.app;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class PdfActivity extends Activity {
    private PdfRenderer document;
    private int index;
    private ImageView image;
    private TextView status;
    private Button previous;
    private Button next;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setFitsSystemWindows(true);
        root.setBackgroundColor(Color.WHITE);
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setLayoutDirection(LinearLayout.LAYOUT_DIRECTION_RTL);
        previous = new Button(this);
        previous.setText("السابق");
        previous.setOnClickListener(view -> render(index - 1));
        next = new Button(this);
        next.setText("التالي");
        next.setOnClickListener(view -> render(index + 1));
        status = new TextView(this);
        Button close = new Button(this);
        close.setText("إغلاق");
        close.setOnClickListener(view -> finish());
        toolbar.addView(previous);
        toolbar.addView(next);
        toolbar.addView(close);
        Button share = new Button(this);
        share.setText("مشاركة");
        share.setOnClickListener(view -> {
            android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND)
                .setType("application/pdf")
                .putExtra(android.content.Intent.EXTRA_STREAM, getIntent().getData());
                send.setClipData(android.content.ClipData.newRawUri("PDF", getIntent().getData()));
                send.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(android.content.Intent.createChooser(send, "مشاركة PDF"));
        });
        toolbar.addView(share);
        root.addView(toolbar);
        root.addView(status);
        image = new ImageView(this);
        image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        root.addView(image, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        try {
            ParcelFileDescriptor descriptor = getContentResolver().openFileDescriptor(getIntent().getData(), "r");
            if (descriptor == null) throw new java.io.IOException("PDF missing");
            try { document = new PdfRenderer(descriptor); }
            catch (Exception error) { descriptor.close(); throw error; }
            render(saved == null ? 0 : saved.getInt("page"));
        } catch (Exception error) { showError(); }
    }

    private void showError() {
        status.setText("تعذر عرض PDF");
        previous.setEnabled(false);
        next.setEnabled(false);
    }

    private void render(int pageIndex) {
        if (document == null || pageIndex < 0 || pageIndex >= document.getPageCount()) return;
        try (PdfRenderer.Page page = document.openPage(pageIndex)) {
            float scale = Math.min(2f, 1600f / Math.max(page.getWidth(), page.getHeight()));
            Bitmap bitmap = Bitmap.createBitmap(Math.max(1, Math.round(page.getWidth() * scale)),
                Math.max(1, Math.round(page.getHeight() * scale)), Bitmap.Config.ARGB_8888);
            bitmap.eraseColor(Color.WHITE);
            page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            image.setImageBitmap(bitmap);
            index = pageIndex;
            status.setText((index + 1) + " / " + document.getPageCount());
            previous.setEnabled(index > 0);
            next.setEnabled(index + 1 < document.getPageCount());
        } catch (RuntimeException error) { showError(); }
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        out.putInt("page", index);
        super.onSaveInstanceState(out);
    }

    @Override protected void onDestroy() {
        if (document != null) document.close();
        super.onDestroy();
    }
}
