/**
 * Where the database is, and how to reach it safely. Node also runs this file as it is (see migrate.ts),
 * so it imports nothing of ours.
 */
import { rootCertificates } from "node:tls"

/** The address the app uses: ours, or the one Supabase's Vercel integration adds. */
export const appUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL

/**
 * The address for updating the tables. That takes a lock, which belongs to one connection, and Supabase's pooler
 * on port 6543 swaps connections between statements. On the same host, port 5432 keeps the same one.
 */
export function migrationUrl() {
  const { DATABASE_URL_UNPOOLED, DATABASE_URL, POSTGRES_URL_NON_POOLING, POSTGRES_URL } = process.env
  // Ours come first as a pair, so the tables updated are always in the database the app uses.
  const url = DATABASE_URL_UNPOOLED || DATABASE_URL || POSTGRES_URL_NON_POOLING || POSTGRES_URL
  if (!url) return undefined
  const parsed = parse(url)
  if (parsed.port === "6543") parsed.port = "5432"
  return parsed.href
}

/**
 * Options for `pg`. Anything not on this computer is encrypted, and its certificate and name are checked, whatever
 * the address says: `pg` lets the address's own ssl settings win, and with sslmode=require it refuses Supabase's certificate.
 */
export function connection(url: string) {
  const parsed = parse(url)
  const query = parsed.searchParams
  const host = query.get("host") || parsed.hostname
  const mode = query.get("sslmode") ?? "disable"
  for (const name of ["ssl", "sslmode", "sslrootcert", "sslcert", "sslkey", "sslnegotiation", "uselibpqcompat"]) query.delete(name)
  const isLocal = /^(localhost|127\.0\.0\.1|\[?::1\]?|\/.*)$/.test(host)
  const ssl = isLocal && mode === "disable" ? false : { ca: authorities(), rejectUnauthorized: true }
  return { connectionString: parsed.href, ssl }
}

function parse(url: string) {
  // The usual error would repeat the address, password included.
  if (!URL.canParse(url)) throw new Error("The database address can't be read. In its password, write characters like / ? # and @ encoded, such as %2F for /.")
  return new URL(url)
}

/** Who may vouch for the database: the usual authorities, Supabase's own, and DATABASE_CA for any other. */
function authorities() {
  const own = process.env.DATABASE_CA?.replaceAll("\\n", "\n")
  return [...rootCertificates, SUPABASE_CA, ...(own ? [own] : [])]
}

/** Public, valid until April 2031. From Database Settings > SSL Configuration > Download certificate (prod-ca-2021.crt). */
const SUPABASE_CA = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----`
