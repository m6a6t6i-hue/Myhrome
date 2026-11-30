package io.myhrome.browser;

import android.graphics.*;
import android.graphics.drawable.Drawable;
import java.util.HashMap;
import java.util.Map;

// One family of line icons for the whole browser chrome, drawn on a 24 unit grid with a round 1.9 unit stroke.
final class Glyph extends Drawable {
    private static final Map<String, Path> CACHE = new HashMap<>();
    private final Path path;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int size;

    Glyph(String name, int color, int sizePx) {
        boolean filled = name.endsWith("-on"); // "star-on": the same shape, filled
        path = path(filled ? name.substring(0, name.length() - 3) : name);
        size = sizePx;
        paint.setStyle(filled ? Paint.Style.FILL_AND_STROKE : Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        paint.setStrokeWidth(1.9f);
        paint.setColor(color);
    }

    @Override public void draw(Canvas c) {
        Rect b = getBounds();
        float s = Math.min(b.width(), b.height()) / 24f;
        c.save();
        c.translate(b.left + (b.width() - 24 * s) / 2, b.top + (b.height() - 24 * s) / 2);
        c.scale(s, s);
        c.drawPath(path, paint);
        c.restore();
    }

    @Override public int getIntrinsicWidth() { return size; }
    @Override public int getIntrinsicHeight() { return size; }
    @Override public void setAlpha(int a) { paint.setAlpha(a); invalidateSelf(); }
    @Override public void setColorFilter(ColorFilter f) { paint.setColorFilter(f); invalidateSelf(); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }

    private static void line(Path p, float... xy) {
        p.moveTo(xy[0], xy[1]);
        for (int i = 2; i + 1 < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
    }

    private static void round(Path p, float l, float t, float r, float b, float radius) {
        p.addRoundRect(new RectF(l, t, r, b), radius, radius, Path.Direction.CW);
    }

    static synchronized Path path(String name) {
        Path cached = CACHE.get(name);
        if (cached != null) return cached;
        Path p = new Path();
        switch (name) {
            case "back": line(p, 19.5f, 12, 4.5f, 12); line(p, 10.5f, 6, 4.5f, 12, 10.5f, 18); break;
            case "forward": line(p, 4.5f, 12, 19.5f, 12); line(p, 13.5f, 6, 19.5f, 12, 13.5f, 18); break;
            case "reload":
                p.addArc(new RectF(5, 5, 19, 19), 35, 285);
                line(p, 18.2f, 3.4f, 17.6f, 7.8f, 13.3f, 7.2f);
                break;
            case "share":
                p.addCircle(17.5f, 5.5f, 2.4f, Path.Direction.CW);
                p.addCircle(6.5f, 12, 2.4f, Path.Direction.CW);
                p.addCircle(17.5f, 18.5f, 2.4f, Path.Direction.CW);
                line(p, 8.6f, 10.8f, 15.4f, 6.8f); line(p, 8.6f, 13.2f, 15.4f, 17.2f);
                break;
            case "find": p.addCircle(10.5f, 10.5f, 6, Path.Direction.CW); line(p, 15, 15, 20, 20); break;
            case "tab": round(p, 4, 4, 20, 20, 3.5f); line(p, 12, 8.5f, 12, 15.5f); line(p, 8.5f, 12, 15.5f, 12); break;
            case "private":
                line(p, 3.5f, 11, 20.5f, 11);
                line(p, 6.5f, 11, 8.3f, 4.8f, 15.7f, 4.8f, 17.5f, 11);
                p.addCircle(7.8f, 16.3f, 2.7f, Path.Direction.CW);
                p.addCircle(16.2f, 16.3f, 2.7f, Path.Direction.CW);
                line(p, 10.5f, 16, 13.5f, 16);
                break;
            case "star": {
                for (int i = 0; i < 10; i++) {
                    double a = Math.toRadians(-90 + i * 36);
                    float r = i % 2 == 0 ? 8.6f : 3.9f;
                    float x = 12 + (float) (r * Math.cos(a)), y = 12.8f + (float) (r * Math.sin(a));
                    if (i == 0) p.moveTo(x, y); else p.lineTo(x, y);
                }
                p.close();
                break;
            }
            case "history":
                p.addCircle(12, 12, 8.5f, Path.Direction.CW);
                line(p, 12, 7.5f, 12, 12, 15.2f, 14);
                break;
            case "download": line(p, 12, 4, 12, 15); line(p, 7, 10.5f, 12, 15.5f, 17, 10.5f); line(p, 5, 19.5f, 19, 19.5f); break;
            case "key":
                p.addCircle(7.5f, 12, 3.6f, Path.Direction.CW);
                line(p, 11.1f, 12, 20.5f, 12); line(p, 17.3f, 12, 17.3f, 15.3f); line(p, 20.5f, 12, 20.5f, 14.5f);
                break;
            case "reader":
                round(p, 5, 3.5f, 19, 20.5f, 2.5f);
                line(p, 8.5f, 8.5f, 15.5f, 8.5f); line(p, 8.5f, 12, 15.5f, 12); line(p, 8.5f, 15.5f, 12.8f, 15.5f);
                break;
            case "translate":
                p.addCircle(12, 12, 8.5f, Path.Direction.CW);
                p.addOval(new RectF(8.3f, 3.5f, 15.7f, 20.5f), Path.Direction.CW);
                line(p, 3.5f, 12, 20.5f, 12);
                break;
            case "media":
                round(p, 3.5f, 5.5f, 20.5f, 18.5f, 3);
                line(p, 10.3f, 9.3f, 14.8f, 12, 10.3f, 14.7f);
                p.close();
                break;
            case "print":
                line(p, 7, 8, 7, 3.8f, 17, 3.8f, 17, 8);
                round(p, 3.5f, 8, 20.5f, 16.5f, 2.2f);
                round(p, 7, 13, 17, 20.5f, 1);
                break;
            case "desktop":
                round(p, 3.5f, 4.5f, 20.5f, 15.5f, 2);
                line(p, 12, 15.5f, 12, 19.5f); line(p, 8, 19.5f, 16, 19.5f);
                break;
            case "shield":
                p.moveTo(12, 3.5f); p.lineTo(19, 6.2f); p.lineTo(19, 11.4f);
                p.cubicTo(19, 15.6f, 16, 18.8f, 12, 20.5f);
                p.cubicTo(8, 18.8f, 5, 15.6f, 5, 11.4f);
                p.lineTo(5, 6.2f); p.close();
                line(p, 9, 12, 11.2f, 14.2f, 15.2f, 10);
                break;
            case "settings":
                line(p, 4, 7, 7, 7); line(p, 11, 7, 20, 7); p.addCircle(9, 7, 2, Path.Direction.CW);
                line(p, 4, 17, 13, 17); line(p, 17, 17, 20, 17); p.addCircle(15, 17, 2, Path.Direction.CW);
                break;
            case "info":
                p.addCircle(12, 12, 8.5f, Path.Direction.CW);
                line(p, 12, 11, 12, 16.5f); line(p, 12, 7.8f, 12, 7.9f);
                break;
            case "home":
                line(p, 3.5f, 11.5f, 12, 4, 20.5f, 11.5f);
                line(p, 6, 9.5f, 6, 20, 18, 20, 18, 9.5f);
                line(p, 10, 20, 10, 14.5f, 14, 14.5f, 14, 20);
                break;
            case "plus": line(p, 12, 5, 12, 19); line(p, 5, 12, 19, 12); break;
            case "more":
                p.addCircle(12, 5.5f, .9f, Path.Direction.CW);
                p.addCircle(12, 12, .9f, Path.Direction.CW);
                p.addCircle(12, 18.5f, .9f, Path.Direction.CW);
                break;
            case "close": line(p, 6, 6, 18, 18); line(p, 18, 6, 6, 18); break;
            case "copy":
                // front sheet and the corner of the one behind it
                round(p, 8.5f, 8.5f, 20, 20, 2.2f);
                p.moveTo(15.5f, 5.5f); p.cubicTo(15.5f, 4.4f, 14.6f, 3.5f, 13.5f, 3.5f); p.lineTo(5.7f, 3.5f); p.cubicTo(4.5f, 3.5f, 3.5f, 4.5f, 3.5f, 5.7f); p.lineTo(3.5f, 13.5f); p.cubicTo(3.5f, 14.6f, 4.4f, 15.5f, 5.5f, 15.5f);
                break;
            case "check": line(p, 5, 12.5f, 10, 17.5f, 19, 7); break;
            case "sync":
                round(p, 2.5f, 4, 15.5f, 13.5f, 1.5f);
                line(p, 6, 16, 11, 16);line(p, 9, 13.5f, 9, 16);
                round(p, 16.5f, 9, 22, 21, 1.3f);
                line(p, 18.5f, 18.5f, 20, 18.5f);
                line(p, 12, 20, 14, 20);line(p, 13, 19, 14, 20, 13, 21);
                break;
            case "edit":
                line(p, 5, 15, 15, 5, 19, 9, 9, 19, 5, 19, 5, 15);line(p, 13, 7, 17, 11);break;
            case "note":
                round(p, 5, 3, 19, 21, 2);
                line(p, 8.5f, 8.5f, 15.5f, 8.5f);
                line(p, 8.5f, 12, 15.5f, 12);
                line(p, 8.5f, 15.5f, 13, 15.5f);
                break;
            default: break;
        }
        CACHE.put(name, p);
        return p;
    }
}
