import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_DESTRUCTIVE_SEED !== 'true') {
    throw new Error('Seed destrutivo bloqueado. Use ALLOW_DESTRUCTIVE_SEED=true apenas em banco de desenvolvimento.');
  }
  console.log('🌱 Starting database seed for Primo Jato – Estética Automotiva...');

  // 1. Clean existing data
  await prisma.auditLog.deleteMany();
  await prisma.consentRecord.deleteMany();
  await prisma.whatsAppMessage.deleteMany();
  await prisma.printJob.deleteMany();
  await prisma.fiscalDocument.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.serviceOrderStatusHistory.deleteMany();
  await prisma.serviceOrderItem.deleteMany();
  await prisma.serviceOrder.deleteMany();
  await prisma.loyaltyTransaction.deleteMany();
  await prisma.loyaltyCycle.deleteMany();
  await prisma.loyaltyReward.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.queueEntry.deleteMany();
  await prisma.plateRecognitionEvent.deleteMany();
  await prisma.cameraConfiguration.deleteMany();
  await prisma.printerConfiguration.deleteMany();
  await prisma.fiscalConfiguration.deleteMany();
  await prisma.businessConfiguration.deleteMany();
  await prisma.service.deleteMany();
  await prisma.serviceCategory.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.user.deleteMany();

  // 2. Create Users
  const passwordHash = await bcrypt.hash('primo123', 10);

  const admin = await prisma.user.create({
    data: {
      name: 'Carlos Mendes',
      username: 'admin',
      email: 'admin@primojato.com.br',
      passwordHash,
      role: 'ADMIN',
      phone: '(11) 99111-2233',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    },
  });

  const raul = await prisma.user.create({
    data: {
      name: 'Raul Primo',
      username: 'raul',
      email: 'raul@primojato.com.br',
      passwordHash,
      role: 'ADMIN',
      phone: '(11) 99999-8888',
      avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
    },
  });

  const gerente = await prisma.user.create({
    data: {
      name: 'Mariana Duarte',
      username: 'gerente',
      email: 'gerente@primojato.com.br',
      passwordHash,
      role: 'GERENTE',
      phone: '(11) 99222-3344',
      avatarUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80',
    },
  });

  const atendente = await prisma.user.create({
    data: {
      name: 'Lucas Silva',
      username: 'atendente',
      email: 'atendimento@primojato.com.br',
      passwordHash,
      role: 'ATENDENTE',
      phone: '(11) 99333-4455',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    },
  });

  const operador1 = await prisma.user.create({
    data: {
      name: 'Rodrigo Santos',
      username: 'operador1',
      email: 'detalhamento@primojato.com.br',
      passwordHash,
      role: 'OPERADOR',
      phone: '(11) 99444-5566',
      avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
    },
  });

  const operador2 = await prisma.user.create({
    data: {
      name: 'Fernando Costa',
      username: 'operador2',
      email: 'fernando@primojato.com.br',
      passwordHash,
      role: 'OPERADOR',
      phone: '(11) 99555-6677',
      avatarUrl: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150&auto=format&fit=crop&q=80',
    },
  });

  // 3. Service Categories
  const catLavagens = await prisma.serviceCategory.create({
    data: { name: 'Lavagens Técnicas', description: 'Serviços de lavagem detalhada e higienização externa', order: 1 },
  });
  const catEstetica = await prisma.serviceCategory.create({
    data: { name: 'Estética & Polimento', description: 'Correção de pintura, polimento técnico e brilho espelhado', order: 2 },
  });
  const catProtecao = await prisma.serviceCategory.create({
    data: { name: 'Proteção & Vitrificação', description: 'Revestimento cerâmico e proteção de pintura de longa duração', order: 3 },
  });
  const catInterna = await prisma.serviceCategory.create({
    data: { name: 'Higienização Interna', description: 'Limpeza profunda de couro, estofados e dutos de ar-condicionado', order: 4 },
  });

  // 4. Services
  const servicosData = [
    { name: 'Lavagem Simples', description: 'Lavagem da carroceria, aspiração básica e pretinho nos pneus', categoryId: catLavagens.id, defaultPrice: 90.0, estimatedDurationMinutes: 45, loyaltyEligible: true, canBeReward: true, maxDiscountPercent: 10.0 },
    { name: 'Lavagem Completa', description: 'Lavagem detalhada com snow foam, aspiração minuciosa, limpeza de caixa de rodas e acabamento premium', categoryId: catLavagens.id, defaultPrice: 150.0, estimatedDurationMinutes: 75, loyaltyEligible: true, canBeReward: false, maxDiscountPercent: 15.0 },
    { name: 'Lavagem Detalhada Primo', description: 'Descontaminação ferrosa de rodas, pincelamento de emblemas e grelhas, selante de pintura rápido', categoryId: catLavagens.id, defaultPrice: 220.0, estimatedDurationMinutes: 100, loyaltyEligible: true, canBeReward: false, maxDiscountPercent: 15.0 },
    { name: 'Lavagem com Cera de Carnaúba', description: 'Aplicação manual de cera nobre de carnaúba para máxima profundidade de cor e hidrorrepelência', categoryId: catLavagens.id, defaultPrice: 280.0, estimatedDurationMinutes: 120, loyaltyEligible: true, canBeReward: false, maxDiscountPercent: 20.0 },
    { name: 'Polimento Comercial', description: 'Remoção de micro-riscos leves, realce do brilho e proteção com selante sintético', categoryId: catEstetica.id, defaultPrice: 550.0, estimatedDurationMinutes: 240, loyaltyEligible: true, canBeReward: false, maxDiscountPercent: 15.0 },
    { name: 'Polimento Técnico Multi-Etapas', description: 'Correção técnica profunda de verniz (corte, refino e lustro) com remoção de 95% dos swirls', categoryId: catEstetica.id, defaultPrice: 980.0, estimatedDurationMinutes: 360, loyaltyEligible: true, canBeReward: false, maxDiscountPercent: 15.0 },
    { name: 'Vitrificação Cerâmica 9H (3 Anos)', description: 'Aplicação de nano-vitrificador cerâmico com garantia de 3 anos contra agentes químicos e UV', categoryId: catProtecao.id, defaultPrice: 1650.0, estimatedDurationMinutes: 480, loyaltyEligible: true, canBeReward: false, maxDiscountPercent: 10.0 },
    { name: 'Vitrificação de Plásticos & Faróis', description: 'Restauração e selagem cerâmica para plásticos externos e lentes dos faróis', categoryId: catProtecao.id, defaultPrice: 350.0, estimatedDurationMinutes: 90, loyaltyEligible: true, canBeReward: false, maxDiscountPercent: 15.0 },
    { name: 'Higienização Interna Completa & Oxi-Sanitização', description: 'Lavagem por extração de bancos, carpetes, teto e sanitização de ozônio para eliminar ácaros e odores', categoryId: catInterna.id, defaultPrice: 420.0, estimatedDurationMinutes: 180, loyaltyEligible: true, canBeReward: false, maxDiscountPercent: 15.0 },
    { name: 'Hidratação de Bancos de Couro', description: 'Limpeza técnica com pH neutro e condicionamento com bálsamo nobre para couro automotivo', categoryId: catInterna.id, defaultPrice: 250.0, estimatedDurationMinutes: 90, loyaltyEligible: true, canBeReward: false, maxDiscountPercent: 15.0 },
    { name: 'Limpeza Técnica de Motor a Vapor', description: 'Higienização a vapor sem risco aos componentes elétricos e verniz de motor protetor', categoryId: catLavagens.id, defaultPrice: 190.0, estimatedDurationMinutes: 60, loyaltyEligible: true, canBeReward: false, maxDiscountPercent: 10.0 },
  ];

  const servicos = [];
  for (const s of servicosData) {
    const created = await prisma.service.create({ data: s });
    servicos.push(created);
  }

  // 5. Customers & Vehicles
  const c1 = await prisma.customer.create({
    data: {
      code: 'CLI-0001',
      name: 'Eduardo Guimarães',
      phone: '(11) 98123-4567',
      whatsapp: '5511981234567',
      email: 'eduardo.guimaraes@email.com',
      document: '213.456.789-00',
      address: 'Alameda Santos, 1200 - Jardins, São Paulo/SP',
      notes: 'Cliente VIP desde 2024. Prefere produtos neutros sem fragrância.',
      privacyConsent: true,
      whatsappAuthorized: true,
      consentDate: new Date('2026-01-10'),
    },
  });

  const v1 = await prisma.vehicle.create({
    data: {
      code: 'CAR-0001',
      plate: 'BRA2E19',
      brand: 'BMW',
      model: '320i M Sport',
      color: 'Preto Safira',
      year: 2024,
      customerId: c1.id,
      notes: 'Pintura vitrificada em 2025. Cuidado especial com as pinças azuis M Sport.',
    },
  });

  const v1_2 = await prisma.vehicle.create({
    data: {
      code: 'CAR-0002',
      plate: 'PJF-8890',
      brand: 'Porsche',
      model: '911 Carrera GTS',
      color: 'Cinza Giz',
      year: 2023,
      customerId: c1.id,
      notes: 'Veículo de fim de semana. Rodas forjadas monotravamento.',
    },
  });

  const c2 = await prisma.customer.create({
    data: {
      code: 'CLI-0002',
      name: 'Patrícia Albuquerque',
      phone: '(11) 97654-3210',
      whatsapp: '5511976543210',
      email: 'patricia.albuquerque@email.com',
      document: '324.567.890-11',
      address: 'Rua Bela Cintra, 850 - Consolação, São Paulo/SP',
      privacyConsent: true,
      whatsappAuthorized: true,
    },
  });

  const v2 = await prisma.vehicle.create({
    data: {
      code: 'CAR-0003',
      plate: 'RKS4D22',
      brand: 'Audi',
      model: 'RS6 Avant',
      color: 'Cinza Nardo',
      year: 2025,
      customerId: c2.id,
    },
  });

  const c3 = await prisma.customer.create({
    data: {
      code: 'CLI-0003',
      name: 'Roberto Valente',
      phone: '(11) 99876-5432',
      whatsapp: '5511998765432',
      email: 'roberto.valente@agroempresa.com.br',
      document: '435.678.901-22',
      address: 'Av. Brigadeiro Faria Lima, 3477 - Itaim Bibi, São Paulo/SP',
      privacyConsent: true,
      whatsappAuthorized: true,
    },
  });

  const v3 = await prisma.vehicle.create({
    data: {
      code: 'CAR-0004',
      plate: 'AGR-9009',
      brand: 'Toyota',
      model: 'Hilux GR-Sport',
      color: 'Branco Pérola',
      year: 2024,
      customerId: c3.id,
      notes: 'Uso misto estrada e fazenda. Exige limpeza técnica de chassi e motor.',
    },
  });

  const c4 = await prisma.customer.create({
    data: {
      code: 'CLI-0004',
      name: 'Juliana Bessa',
      phone: '(11) 98888-1122',
      whatsapp: '5511988881122',
      email: 'juliana.bessa@design.com',
      privacyConsent: true,
      whatsappAuthorized: true,
    },
  });

  const v4 = await prisma.vehicle.create({
    data: {
      code: 'CAR-0005',
      plate: 'MEC3A88',
      brand: 'Mercedes-Benz',
      model: 'C300 AMG Line',
      color: 'Azul Cavansite',
      year: 2023,
      customerId: c4.id,
    },
  });

  // 6. Loyalty Cycles
  // Cliente 1 tem 9 de 10 lavagens (prestes a ganhar lavagem grátis!)
  const loyaltyCycle1 = await prisma.loyaltyCycle.create({
    data: {
      customerId: c1.id,
      vehicleId: v1.id,
      cycleNumber: 1,
      targetCount: 10,
      validDays: 60,
      currentCount: 9,
      status: 'ACTIVE',
      startDate: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000),
      expirationDate: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000),
    },
  });

  // Cliente 2 tem 4 de 10 lavagens
  await prisma.loyaltyCycle.create({
    data: {
      customerId: c2.id,
      vehicleId: v2.id,
      cycleNumber: 1,
      targetCount: 10,
      validDays: 60,
      currentCount: 4,
      status: 'ACTIVE',
      startDate: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
      expirationDate: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000),
    },
  });

  // Cliente 3 tem 10 de 10 e uma recompensa ativa pronta para resgate
  const loyaltyCycle3 = await prisma.loyaltyCycle.create({
    data: {
      customerId: c3.id,
      vehicleId: v3.id,
      cycleNumber: 1,
      targetCount: 10,
      validDays: 60,
      currentCount: 10,
      status: 'COMPLETED',
      startDate: new Date(Date.now() - 50 * 24 * 60 * 60 * 1000),
      expirationDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.loyaltyReward.create({
    data: {
      customerId: c3.id,
      rewardType: 'LAVAGEM_SIMPLES_GRATIS',
      isRedeemed: false,
    },
  });

  // 7. Active Service Orders (Boxes 1 to 6)
  // Box 1: Em Lavagem (BMW 320i)
  const os1 = await prisma.serviceOrder.create({
    data: {
      orderNumber: 'OS-0001',
      customerId: c1.id,
      vehicleId: v1.id,
      originalPrice: 220.0,
      adjustedPrice: 220.0,
      discountAmount: 0.0,
      finalTotal: 220.0,
      paymentMethod: 'PIX',
      paymentStatus: 'PAGO',
      employeeId: operador1.id,
      boxNumber: 1,
      status: 'EM_LAVAGEM',
      entryDate: new Date(Date.now() - 40 * 60 * 1000),
      notes: 'Cliente aguardando na sala VIP.',
      whatsappStatus: 'NAO_ENVIADO',
      printStatus: 'IMPRESSO',
      fiscalStatus: 'EMITIDO',
      items: {
        create: [
          { serviceId: servicos[2].id, originalPrice: 220.0, adjustedPrice: 220.0, quantity: 1, employeeId: operador1.id },
        ],
      },
      statusHistory: {
        create: [
          { previousStatus: 'AGUARDANDO', newStatus: 'EM_AVALIACAO', changedById: atendente.id, timestamp: new Date(Date.now() - 35 * 60 * 1000) },
          { previousStatus: 'EM_AVALIACAO', newStatus: 'EM_LAVAGEM', changedById: operador1.id, timestamp: new Date(Date.now() - 30 * 60 * 1000) },
        ],
      },
    },
  });

  // Box 2: Em Detalhamento (Audi RS6)
  const os2 = await prisma.serviceOrder.create({
    data: {
      orderNumber: 'OS-0002',
      customerId: c2.id,
      vehicleId: v2.id,
      originalPrice: 1230.0,
      adjustedPrice: 1100.0,
      discountAmount: 130.0,
      discountJustification: 'Desconto promocional para combo Polimento + Higienização',
      finalTotal: 1100.0,
      paymentMethod: 'CARTAO_CREDITO',
      paymentStatus: 'PAGO',
      employeeId: operador2.id,
      boxNumber: 2,
      status: 'EM_DETALHAMENTO',
      entryDate: new Date(Date.now() - 120 * 60 * 1000),
      notes: 'Remover marcas de água no teto panorâmico.',
      whatsappStatus: 'NAO_ENVIADO',
      printStatus: 'IMPRESSO',
      fiscalStatus: 'EMITIDO',
      items: {
        create: [
          { serviceId: servicos[5].id, originalPrice: 980.0, adjustedPrice: 880.0, discount: 100.0, quantity: 1, employeeId: operador2.id },
          { serviceId: servicos[9].id, originalPrice: 250.0, adjustedPrice: 220.0, discount: 30.0, quantity: 1, employeeId: operador2.id },
        ],
      },
      statusHistory: {
        create: [
          { previousStatus: 'AGUARDANDO', newStatus: 'EM_LAVAGEM', changedById: atendente.id, timestamp: new Date(Date.now() - 110 * 60 * 1000) },
          { previousStatus: 'EM_LAVAGEM', newStatus: 'EM_DETALHAMENTO', changedById: operador2.id, timestamp: new Date(Date.now() - 50 * 60 * 1000) },
        ],
      },
    },
  });

  // Box 3: Em Avaliação (Hilux GR-Sport)
  const os3 = await prisma.serviceOrder.create({
    data: {
      orderNumber: 'OS-0003',
      customerId: c3.id,
      vehicleId: v3.id,
      originalPrice: 340.0,
      adjustedPrice: 340.0,
      discountAmount: 0.0,
      finalTotal: 340.0,
      paymentMethod: 'FATURADO',
      paymentStatus: 'PENDENTE',
      employeeId: operador1.id,
      boxNumber: 3,
      status: 'EM_AVALIACAO',
      entryDate: new Date(Date.now() - 15 * 60 * 1000),
      items: {
        create: [
          { serviceId: servicos[1].id, originalPrice: 150.0, adjustedPrice: 150.0, quantity: 1 },
          { serviceId: servicos[10].id, originalPrice: 190.0, adjustedPrice: 190.0, quantity: 1 },
        ],
      },
    },
  });

  // Box 4: Pronto para retirada (Mercedes C300)
  const os4 = await prisma.serviceOrder.create({
    data: {
      orderNumber: 'OS-0004',
      customerId: c4.id,
      vehicleId: v4.id,
      originalPrice: 280.0,
      adjustedPrice: 280.0,
      discountAmount: 0.0,
      finalTotal: 280.0,
      paymentMethod: 'PIX',
      paymentStatus: 'PAGO',
      employeeId: operador2.id,
      boxNumber: 4,
      status: 'PRONTO',
      entryDate: new Date(Date.now() - 180 * 60 * 1000),
      finishDate: new Date(Date.now() - 10 * 60 * 1000),
      whatsappStatus: 'ENVIADO',
      printStatus: 'IMPRESSO',
      fiscalStatus: 'EMITIDO',
      items: {
        create: [
          { serviceId: servicos[3].id, originalPrice: 280.0, adjustedPrice: 280.0, quantity: 1 },
        ],
      },
      statusHistory: {
        create: [
          { previousStatus: 'EM_DETALHAMENTO', newStatus: 'PRONTO', changedById: operador2.id, timestamp: new Date(Date.now() - 10 * 60 * 1000) },
        ],
      },
    },
  });

  // Box 5: Entregue (Porsche 911)
  await prisma.serviceOrder.create({
    data: {
      orderNumber: 'OS-0005',
      customerId: c1.id,
      vehicleId: v1_2.id,
      originalPrice: 1650.0,
      adjustedPrice: 1650.0,
      discountAmount: 0.0,
      finalTotal: 1650.0,
      paymentMethod: 'CARTAO_CREDITO',
      paymentStatus: 'PAGO',
      employeeId: operador1.id,
      boxNumber: 5,
      status: 'ENTREGUE',
      entryDate: new Date(Date.now() - 48 * 60 * 60 * 1000),
      finishDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
      whatsappStatus: 'ENVIADO',
      printStatus: 'IMPRESSO',
      fiscalStatus: 'EMITIDO',
      items: {
        create: [
          { serviceId: servicos[6].id, originalPrice: 1650.0, adjustedPrice: 1650.0, quantity: 1 },
        ],
      },
    },
  });

  // Box 6: Aguardando fila
  await prisma.serviceOrder.create({
    data: {
      orderNumber: 'OS-0006',
      customerId: c2.id,
      vehicleId: v2.id,
      originalPrice: 150.0,
      adjustedPrice: 150.0,
      discountAmount: 0.0,
      finalTotal: 150.0,
      paymentMethod: 'PIX',
      paymentStatus: 'PENDENTE',
      boxNumber: 6,
      status: 'AGUARDANDO',
      entryDate: new Date(Date.now() - 5 * 60 * 1000),
      items: {
        create: [
          { serviceId: servicos[1].id, originalPrice: 150.0, adjustedPrice: 150.0, quantity: 1 },
        ],
      },
    },
  });

  // 8. Fiscal Configuration
  await prisma.fiscalConfiguration.create({
    data: {
      companyName: 'Primo Jato Estética Automotiva Ltda',
      tradeName: 'Primo Jato',
      cnpj: '57.981.514/0001-92',
      stateRegistration: '123.456.789.110',
      municipalRegistration: '9876543-2',
      taxRegime: 'SIMPLES_NACIONAL',
      issRate: 5.0,
      environment: 'HOMOLOGACAO',
    },
  });

  // 9. Camera Configuration & ANPR Events
  await prisma.cameraConfiguration.create({
    data: {
      name: 'Câmera Entrada Portaria - ANPR Box 1',
      streamUrl: 'rtsp://192.168.1.100:554/live/stream1',
      location: 'Portão Principal de Entrada',
      protocol: 'RTSP',
      isAnprEnabled: true,
      active: true,
    },
  });

  await prisma.plateRecognitionEvent.create({
    data: {
      plateRecognized: 'BRA2E19',
      confidenceScore: 0.99,
      cameraSource: 'Câmera Entrada Portaria',
      customerFound: true,
      vehicleFound: true,
      processedAt: new Date(Date.now() - 42 * 60 * 1000),
    },
  });

  await prisma.plateRecognitionEvent.create({
    data: {
      plateRecognized: 'RKS4D22',
      confidenceScore: 0.97,
      cameraSource: 'Câmera Entrada Portaria',
      customerFound: true,
      vehicleFound: true,
      processedAt: new Date(Date.now() - 125 * 60 * 1000),
    },
  });

  // 10. Business & Printer Configurations
  await prisma.businessConfiguration.create({
    data: {
      companyName: 'Primo Jato – Estética Automotiva',
      phone: '(81) 99755-8716',
      whatsapp: '5581997558716',
      address: 'Rua Floriano Peixoto, 383 - Prazeres\nJaboatão dos Guararapes/PE',
      defaultBoxCount: 6,
      loyaltyRuleDays: 60,
      loyaltyRuleCount: 10,
    },
  });

  await prisma.printerConfiguration.create({
    data: {
      name: 'Térmica 80mm - Balcão Recepção',
      type: 'BROWSER',
      paperWidthMm: 80,
      autoPrintOnOS: true,
      active: true,
    },
  });

  // 11. Appointments
  await prisma.appointment.create({
    data: {
      customerId: c1.id,
      vehicleId: v1_2.id,
      serviceId: servicos[6].id,
      scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      boxNumber: 1,
      status: 'CONFIRMADO',
      notes: 'Cliente trará o 911 às 09:00 para revisão da vitrificação.',
    },
  });

  await prisma.appointment.create({
    data: {
      customerId: c4.id,
      vehicleId: v4.id,
      serviceId: servicos[4].id,
      scheduledAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      boxNumber: 2,
      status: 'AGENDADO',
      notes: 'Polimento comercial antes de viagem.',
    },
  });

  console.log('✅ Database seeded successfully with Primo Jato data!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
