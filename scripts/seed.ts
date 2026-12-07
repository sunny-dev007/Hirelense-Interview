import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // Hidden test account
  const testHash = await bcrypt.hash('pA7#RaY1ox', 12);
  await prisma.user.upsert({
    where: { email: 'abacus-c397ba7f@example.com' },
    update: {},
    create: {
      email: 'abacus-c397ba7f@example.com',
      name: 'Test Admin',
      hashedPassword: testHash,
      role: 'hr',
    },
  });

  console.log('Seed completed successfully');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
