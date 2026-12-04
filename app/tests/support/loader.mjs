const LIB_URL = new URL("../../src/lib/", import.meta.url).href;

const STUBS = {
  "react-native": new URL("./stubs/react-native.mjs", import.meta.url).href,
  "@react-native-async-storage/async-storage": new URL("./stubs/async-storage.mjs", import.meta.url).href,
  "expo-secure-store": new URL("./stubs/secure-store.mjs", import.meta.url).href,
};

const RELATIVE_STUBS = {
  "./config": new URL("./stubs/config.mjs", import.meta.url).href,
  "./googleSignIn": new URL("./stubs/google-sign-in.mjs", import.meta.url).href,
};

export async function resolve(specifier, context, nextResolve) {
  if (STUBS[specifier]) return { url: STUBS[specifier], shortCircuit: true };
  if (RELATIVE_STUBS[specifier] && context.parentURL?.startsWith(LIB_URL)) {
    return { url: RELATIVE_STUBS[specifier], shortCircuit: true };
  }
  if (context.parentURL?.startsWith(LIB_URL) && specifier.startsWith("./") && !/\.[a-z]+$/.test(specifier)) {
    return { url: new URL(`${specifier}.js`, context.parentURL).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith(LIB_URL) && url.endsWith(".js")) {
    const result = await nextLoad(url, { ...context, format: "module" });
    return { ...result, format: "module" };
  }
  return nextLoad(url, context);
}
