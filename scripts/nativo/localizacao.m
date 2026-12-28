// Autorização de localização do macOS para o Navegador. O Chromium lê a posição pelo CoreLocation, mas o Electron nunca
// chama requestWhenInUseAuthorization: o macOS não pergunta, e o site espera até o tempo esgotar. Este módulo só vê e
// pede a autorização; nunca lê a posição. Compilado por scripts/package.mjs para Resources/localizacao.node.
//   estado(): CLAuthorizationStatus (0 ainda não perguntou, 1 restrito, 2 negado, 3 e 4 liberado)
//   pedir():  mostra a pergunta do macOS (a resposta aparece em estado()); chamar na thread principal
#import <CoreLocation/CoreLocation.h>
#include <stddef.h>

// O pedaço da Node-API que usamos (ABI estável), para não depender dos cabeçalhos do Node.
typedef struct napi_env__ *napi_env;
typedef struct napi_value__ *napi_value;
typedef struct napi_callback_info__ *napi_callback_info;
typedef napi_value (*napi_callback)(napi_env, napi_callback_info);
extern int napi_create_int32(napi_env, int32_t, napi_value *);
extern int napi_create_function(napi_env, const char *, size_t, napi_callback, void *, napi_value *);
extern int napi_set_named_property(napi_env, napi_value, const char *, napi_value);

static CLLocationManager *gerente(void) {
  static CLLocationManager *g; static dispatch_once_t uma;
  dispatch_once(&uma, ^{ g = [CLLocationManager new]; });
  return g;
}
static napi_value estado(napi_env env, napi_callback_info info) {
  napi_value v = NULL; napi_create_int32(env, (int32_t)gerente().authorizationStatus, &v); return v;
}
static napi_value pedir(napi_env env, napi_callback_info info) { [gerente() requestWhenInUseAuthorization]; return NULL; }

__attribute__((visibility("default"))) int32_t node_api_module_get_api_version_v1(void) { return 8; }
__attribute__((visibility("default"))) napi_value napi_register_module_v1(napi_env env, napi_value exports) {
  napi_value f;
  napi_create_function(env, "estado", 6, estado, NULL, &f); napi_set_named_property(env, exports, "estado", f);
  napi_create_function(env, "pedir", 5, pedir, NULL, &f); napi_set_named_property(env, exports, "pedir", f);
  return exports;
}
