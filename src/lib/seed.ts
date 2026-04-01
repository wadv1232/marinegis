import { hash } from 'bcryptjs';
import { db } from '@/lib/db';

/**
 * Seed default admin user if no sysadmin exists.
 * Run with: bun run src/lib/seed.ts
 *
 * Default credentials: admin@maritime.com / admin123
 */
async function seed() {
  try {
    console.log('🌱 Seeding database...');

    // Check if any sysadmin already exists
    const existingAdmin = await db.user.findFirst({
      where: { role: 'sysadmin' },
    });

    if (existingAdmin) {
      console.log('✅ Sysadmin already exists, skipping seed.');
      console.log(`   Email: ${existingAdmin.email}`);
      return;
    }

    // Create default admin
    const hashedPassword = await hash('admin123', 12);

    const admin = await db.user.create({
      data: {
        email: 'admin@maritime.com',
        name: '系统管理员',
        password: hashedPassword,
        role: 'sysadmin',
        avatar: '',
        isActive: true,
      },
    });

    console.log('✅ Default admin created successfully!');
    console.log(`   Email: ${admin.email}`);
    console.log(`   Name: ${admin.name}`);
    console.log(`   Role: ${admin.role}`);
    console.log(`   Password: admin123`);
    console.log('');
    console.log('⚠️  Please change the default password after first login.');
  } catch (error) {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  } finally {
    await db.$disconnect();
  }
}

seed();
