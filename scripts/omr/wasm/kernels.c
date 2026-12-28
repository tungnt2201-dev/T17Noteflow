// The three loops the symbol network spends its time in. Arrays are rows x columns x channels, channels padded to a multiple of 8.
#include <wasm_simd128.h>
#define EXPORT(n) __attribute__((export_name(n)))
typedef v128_t V;
static inline V six(V a) { return wasm_f32x4_pmin(wasm_f32x4_pmax(a, wasm_f32x4_splat(0)), wasm_f32x4_splat(6)); }
// n pixels, ci channels in, co out; weights in blocks of 8 outputs: [block][ci][8]
EXPORT("pw") void pw(const float *x, float *y, int n, int ci, int co, const float *w, const float *b, int relu) {
  for (int o = 0; o < co; o += 8, w += ci * 8, b += 8) {
    const V b0 = wasm_v128_load(b), b1 = wasm_v128_load(b + 4); int i = 0;
    for (; i + 1 < n; i += 2) {
      const float *p = x + i * ci, *q = p + ci, *k = w; V a0 = b0, a1 = b1, c0 = b0, c1 = b1;
      for (int c = 0; c < ci; c++, k += 8) { V s = wasm_v128_load32_splat(p + c), t = wasm_v128_load32_splat(q + c), k0 = wasm_v128_load(k), k1 = wasm_v128_load(k + 4); a0 = wasm_f32x4_add(a0, wasm_f32x4_mul(s, k0)); a1 = wasm_f32x4_add(a1, wasm_f32x4_mul(s, k1)); c0 = wasm_f32x4_add(c0, wasm_f32x4_mul(t, k0)); c1 = wasm_f32x4_add(c1, wasm_f32x4_mul(t, k1)); }
      if (relu) { a0 = six(a0); a1 = six(a1); c0 = six(c0); c1 = six(c1); }
      float *z = y + i * co + o; wasm_v128_store(z, a0); wasm_v128_store(z + 4, a1); wasm_v128_store(z + co, c0); wasm_v128_store(z + co + 4, c1);
    }
    for (; i < n; i++) {
      const float *p = x + i * ci, *k = w; V a0 = b0, a1 = b1;
      for (int c = 0; c < ci; c++, k += 8) { V s = wasm_v128_load32_splat(p + c); a0 = wasm_f32x4_add(a0, wasm_f32x4_mul(s, wasm_v128_load(k))); a1 = wasm_f32x4_add(a1, wasm_f32x4_mul(s, wasm_v128_load(k + 4))); }
      if (relu) { a0 = six(a0); a1 = six(a1); }
      float *z = y + i * co + o; wasm_v128_store(z, a0); wasm_v128_store(z + 4, a1);
    }
  }
}
// one filter of k x k per channel: weights [k*k][c]
EXPORT("dw") void dw(const float *x, float *y, int w, int h, int c, int k, int s, const float *f) {
  const int r = k / 2, w2 = (w + s - 1) / s, h2 = (h + s - 1) / s;
  for (int j = 0; j < h2; j++) for (int i = 0; i < w2; i++) {
    float *z = y + (j * w2 + i) * c; const int cy = j * s, cx = i * s;
    for (int q = 0; q < c; q += 8) {
      V a0 = wasm_f32x4_splat(0), a1 = a0;
      for (int v = 0; v < k; v++) { const int yy = cy + v - r; if (yy < 0 || yy >= h) continue; for (int u = 0; u < k; u++) { const int xx = cx + u - r; if (xx < 0 || xx >= w) continue; const float *p = x + (yy * w + xx) * c + q, *g = f + (v * k + u) * c + q; a0 = wasm_f32x4_add(a0, wasm_f32x4_mul(wasm_v128_load(p), wasm_v128_load(g))); a1 = wasm_f32x4_add(a1, wasm_f32x4_mul(wasm_v128_load(p + 4), wasm_v128_load(g + 4))); } }
      wasm_v128_store(z + q, a0); wasm_v128_store(z + q + 4, a1);
    }
  }
}
// one channel in, k x k, stride 2: weights [k*k][co]
EXPORT("first") void first(const float *x, float *y, int w, int h, int co, int k, const float *f, const float *b) {
  const int r = k / 2, w2 = w / 2, h2 = h / 2;
  for (int j = 0; j < h2; j++) for (int i = 0; i < w2; i++) {
    float *z = y + (j * w2 + i) * co;
    for (int q = 0; q < co; q += 4) {
      V a = wasm_v128_load(b + q);
      for (int v = 0; v < k; v++) { const int yy = j * 2 + v - r; if (yy < 0 || yy >= h) continue; for (int u = 0; u < k; u++) { const int xx = i * 2 + u - r; if (xx < 0 || xx >= w) continue; a = wasm_f32x4_add(a, wasm_f32x4_mul(wasm_f32x4_splat(x[yy * w + xx]), wasm_v128_load(f + (v * k + u) * co + q))); } }
      wasm_v128_store(z + q, six(a));
    }
  }
}
EXPORT("add") void add(float *y, const float *x, int n) { for (int i = 0; i < n; i += 4) wasm_v128_store(y + i, wasm_f32x4_add(wasm_v128_load(y + i), wasm_v128_load(x + i))); }
// y (w x h) += x (half size), every pixel doubled
EXPORT("up") void up(float *y, const float *x, int w, int h, int c) { for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { float *z = y + (j * w + i) * c; const float *p = x + ((j >> 1) * (w >> 1) + (i >> 1)) * c; for (int q = 0; q < c; q += 4) wasm_v128_store(z + q, wasm_f32x4_add(wasm_v128_load(z + q), wasm_v128_load(p + q))); } }
