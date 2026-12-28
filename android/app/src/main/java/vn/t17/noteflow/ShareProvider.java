package vn.t17.noteflow;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;

import java.io.File;
import java.io.FileNotFoundException;

/** Lets the app the user picks in the share sheet read one exported file, and the camera app write one photo, both in the cache folder. */
public class ShareProvider extends ContentProvider {
    static File dir(android.content.Context c) { return new File(c.getCacheDir(), "share"); }

    static File photos(android.content.Context c) { return new File(c.getCacheDir(), "photo"); }

    static Uri uri(android.content.Context c, File f) {
        Uri.Builder b = new Uri.Builder().scheme("content").authority(c.getPackageName() + ".share");
        if (photos(c).equals(f.getParentFile())) b.appendPath("photo");
        return b.appendPath(f.getName()).build();
    }

    private static boolean isPhoto(Uri uri) { return uri.getPathSegments().size() == 2 && "photo".equals(uri.getPathSegments().get(0)); }

    private File file(Uri uri) {
        // the last path segment only, so a crafted address cannot leave the folder
        return new File(isPhoto(uri) ? photos(getContext()) : dir(getContext()), new File(String.valueOf(uri.getLastPathSegment())).getName());
    }

    @Override public boolean onCreate() { return true; }

    @Override public String getType(Uri uri) {
        String name = file(uri).getName();
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(name.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT));
        return type != null ? type : "application/octet-stream";
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if ("r".equals(mode)) return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.MODE_READ_ONLY);
        if (!isPhoto(uri)) throw new FileNotFoundException("read only");
        return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.parseMode(mode));
    }

    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
        String[] cols = projection != null ? projection : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        File f = file(uri);
        MatrixCursor c = new MatrixCursor(cols, 1);
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(cols[i])) row[i] = f.getName();
            else if (OpenableColumns.SIZE.equals(cols[i])) row[i] = f.length();
        }
        c.addRow(row);
        return c;
    }

    @Override public Uri insert(Uri uri, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String s, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
}
