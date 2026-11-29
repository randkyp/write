# Share link payload lives in the URL fragment, versioned

A **Share link** carries the whole **Buffer** as UTF-8 → `CompressionStream('deflate-raw')` → base64url, placed in the URL fragment (`#…`) and prefixed with a version tag. The fragment never reaches the server, so GitHub Pages' URL limits don't apply and the text isn't logged; built-in APIs avoid a compression library. Links already sent to chats can't be recalled, so the decoder must keep accepting every version tag ever issued.
