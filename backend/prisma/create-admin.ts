import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || name.length < 2) {
    throw new Error('ADMIN_NAME não foi informado ou é inválido.');
  }

  if (!email || !email.includes('@')) {
    throw new Error('ADMIN_EMAIL não foi informado ou é inválido.');
  }

  if (!password || password.length < 12) {
    throw new Error(
      'ADMIN_PASSWORD deve ter pelo menos 12 caracteres.'
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const existingAdmin = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
    },
  });

  if (existingAdmin) {
    const updatedAdmin = await prisma.user.update({
      where: { id: existingAdmin.id },
      data: {
        name,
        passwordHash,
        role: 'ADMIN',
        active: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
      },
    });

    console.log('Administrador atualizado com sucesso:');
    console.log(updatedAdmin);
    return;
  }

  const admin = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      role: 'ADMIN',
      active: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
    },
  });

  console.log('Administrador criado com sucesso:');
  console.log(admin);
}

main()
  .catch((error) => {
    console.error('Erro ao criar administrador:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
