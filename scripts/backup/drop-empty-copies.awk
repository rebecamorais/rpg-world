# Takes the COPY blocks without rows out of data.sql. Stops with an error when the file was cut inside
# one: what comes out must never pass for a whole dump.
header != "" {
  if ($0 == "\\.") copying = 0
  else { print header; print }
  header = ""
  next
}
copying { if ($0 == "\\.") copying = 0; print; next }
/^COPY .* FROM stdin;$/ { header = $0; copying = 1; next }
{ print }
END { if (copying) exit 1 }
