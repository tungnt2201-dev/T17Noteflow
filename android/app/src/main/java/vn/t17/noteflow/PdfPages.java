package vn.t17.noteflow;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.UUID;

/** One PDF at a time, one page at a time. The file is copied first because online folders cannot be read out of order. */
class PdfPages {
    private static final long MAX = 300L << 20;
    private static final int MAX_WIDTH = 4000;
    private PdfRenderer doc;
    private File copy;
    private String token = "";

    synchronized void open(File to, InputStream in) throws IOException {
        close();
        if (in == null) throw new IOException("no file");
        copy = to;
        try (OutputStream out = new FileOutputStream(to)) {
            byte[] b = new byte[1 << 16];
            long n = 0;
            for (int k; (k = in.read(b)) > 0; ) { if ((n += k) > MAX) throw new IOException("too large"); out.write(b, 0, k); }
        }
        ParcelFileDescriptor fd = ParcelFileDescriptor.open(to, ParcelFileDescriptor.MODE_READ_ONLY);
        try { doc = new PdfRenderer(fd); } catch (IOException | RuntimeException e) { fd.close(); close(); throw e; }
        token = UUID.randomUUID().toString();
    }

    synchronized String token() { return token; }

    synchronized int count() { return doc == null ? 0 : doc.getPageCount(); }

    /** Page index (from 0) as JPEG, width pixels wide. */
    synchronized byte[] page(String of, int index, int width) throws IOException {
        if (doc == null || !token.equals(of)) throw new IOException("closed");
        try (PdfRenderer.Page p = doc.openPage(index)) {
            int w = Math.max(16, Math.min(MAX_WIDTH, width)), h = Math.max(1, Math.round((float) w * p.getHeight() / p.getWidth()));
            if (h > MAX_WIDTH * 1.5f) { w = Math.round(w * MAX_WIDTH * 1.5f / h); h = Math.round(MAX_WIDTH * 1.5f); }
            Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            try {
                b.eraseColor(Color.WHITE);
                p.render(b, null, null, w > 800 ? PdfRenderer.Page.RENDER_MODE_FOR_PRINT : PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                ByteArrayOutputStream out = new ByteArrayOutputStream(1 << 19);
                b.compress(Bitmap.CompressFormat.JPEG, w > 800 ? 92 : 75, out);
                return out.toByteArray();
            } finally { b.recycle(); }
        }
    }

    synchronized void close() {
        if (doc != null) { try { doc.close(); } catch (RuntimeException ignored) { /* already closed */ } }
        doc = null;
        token = "";
        if (copy != null) copy.delete();
        copy = null;
    }
}
