export function sanitiseSchema(source) {
  // pg_dump emits each CREATE TRIGGER on one line. Never retain hosted webhook
  // arguments (which can contain credentials) or run outbound production hooks.
  const cleaned = source.replace(/^CREATE TRIGGER [^\r\n]+EXECUTE FUNCTION supabase_functions\.http_request\([^\r\n]+\);\r?$/gm,
    '-- Hosted outbound webhook omitted from this local test schema.')
  if (cleaned.includes('supabase_functions.http_request')) throw new Error('Unrecognised outbound webhook format; refusing snapshot')
  return cleaned
}
