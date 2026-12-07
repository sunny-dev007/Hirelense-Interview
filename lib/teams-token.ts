import fs from 'fs';
import os from 'os';
import path from 'path';

// Reads the Microsoft (Teams/Graph) access token.
// Prefers the live platform secrets file (refreshed whenever Teams is reconnected),
// falling back to the project copy bundled for deployment. No long-lived in-memory
// cache, so reconnecting Teams takes effect without a server restart.
function readTokenFrom(file: string): string {
  try {
    const resolved = path.isAbsolute(file) ? file : path.resolve(/*turbopackIgnore: true*/ process.cwd(), file);
    const data = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ resolved, 'utf-8'));
    return (
      data?.teams?.secrets?.access_token?.value ||
      data?.TEAMS?.secrets?.access_token?.value ||
      data?.teams?.secrets?.token?.value ||
      ''
    );
  } catch {
    return '';
  }
}

export function getTeamsAccessToken(): string {
  // In preview/localhost the platform keeps a freshly-refreshed secrets file under the
  // home config dir; derive that path at runtime (it simply won't exist on deploy, where
  // the packaged project copy is used instead).
  const liveConfig = path.join(os.homedir(), '.config', 'abacusai_auth_secrets.json');
  const projectCopy = process.env.TEAMS_ACCESS_TOKEN_FILE || 'data/auth-secrets.json';

  return readTokenFrom(liveConfig) || readTokenFrom(projectCopy);
}
