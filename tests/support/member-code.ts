/**
 * Issues a real member login code, for the browser walk to type in.
 *
 * The code never crosses the API by design, so a test cannot read it from
 * the response. This asks the same function the login route asks, so the
 * walk stays honest: the member signs in through the real form with a real
 * code, exactly as they would on their phone.
 */
import { config } from 'dotenv';
config({ path: '/home/claude/gym-cloud/.env' });

import { requestMemberOtp } from '@gym/core';

async function main(): Promise<void> {
  const [identifier, organizationSlug] = process.argv.slice(2);
  const result = await requestMemberOtp({
    identifier: identifier!,
    organizationSlug: organizationSlug!,
    ipAddress: '203.0.113.9',
  });
  if (!result.code) throw new Error('no code issued — wrong gym slug or member?');
  process.stdout.write(`${result.code}\n`);
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    process.exit(1);
  },
);
