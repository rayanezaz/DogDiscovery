// Never include raw database errors or connection strings in user-facing output.
export function isUnavailable(error) {
  const code=error?.code || error?.cause?.code;
  return ['ECONNREFUSED','ECONNRESET','ETIMEDOUT','ENOTFOUND','EAI_AGAIN','EPIPE','57P01','57P02','57P03','53300','08000','08001','08003','08004','08006'].includes(code)
    || /tenant\/user .*not found|tenant or user not found|connection terminated|connection timeout|timeout exceeded when trying to connect/i.test(error?.message || '');
}
export function startupAdvice(error) {
  const code=error?.code || error?.cause?.code;
  if(/tenant\/user .*not found|tenant or user not found/i.test(error?.message || '')) return 'Supabase cannot find this project on the configured pooler. Check that the project is active (not paused or still restoring), then compare DATABASE_URL with Connect → Session pooler. Keep port 5432.';
  if(code==='28P01') return 'Database authentication failed. Check the username and password in DATABASE_URL. URL-encode special characters in the password.';
  if(['SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','CERT_HAS_EXPIRED','DEPTH_ZERO_SELF_SIGNED_CERT'].includes(code)) return 'Database certificate verification failed. Check PGSSLROOTCERT and download the current root certificate from your Supabase project. Keep certificate verification enabled.';
  if(code==='ENOENT') return 'A required file is missing. Check that PGSSLROOTCERT points to your downloaded certificate.';
  if(isUnavailable(error)) return 'The database is unreachable. Check your connection and the Supabase project status. If it was paused, restore it and wait until it is ready.';
  return 'Check DATABASE_URL, the Session pooler port (5432), and PGSSLROOTCERT in .env. See SUPABASE_SETUP.md for setup instructions.';
}
