/** URLs de licenças abertas aceites para extração integral de documentos. */
const OPEN_LICENSE_PATHS = new Set([
  "/licenses/by/4.0",
  "/licenses/by/3.0",
  "/licenses/by-sa/4.0",
  "/licenses/by-sa/3.0",
  "/publicdomain/zero/1.0",
]);

/** Confirma que um URL identifica uma licença aberta explicitamente suportada. */
export function isOpenLicenseUrl(licenseUrl: string | undefined): boolean {
  if (!licenseUrl) {
    return false;
  }

  try {
    /** URL analisado para verificar protocolo, domínio e caminho da licença. */
    const url = new URL(licenseUrl);
    return (
      url.protocol === "https:" &&
      url.hostname === "creativecommons.org" &&
      OPEN_LICENSE_PATHS.has(url.pathname.replace(/\/+$/, ""))
    );
  } catch {
    return false;
  }
}
