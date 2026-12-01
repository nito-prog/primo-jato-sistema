const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Populando dados financeiros e de serviços para Primo Jato...');

  // Obter ou criar um usuário
  let user = await prisma.user.findFirst();
  if (!user) {
    user = await prisma.user.create({
      data: {
        name: 'Carlos Mendes',
        username: 'admin',
        email: 'admin@primojato.com.br',
        passwordHash: '$2a$10$WkG...xyz',
        role: 'ADMIN',
      },
    });
  }

  // Obter ou criar categorias e serviços para OS
  let category = await prisma.serviceCategory.findFirst();
  if (!category) {
    category = await prisma.serviceCategory.create({
      data: { name: 'Lavagens Técnicas', description: 'Serviços de lavagem' },
    });
  }

  let service1 = await prisma.service.findFirst({ where: { name: 'Lavagem Completa' } });
  if (!service1) {
    service1 = await prisma.service.create({
      data: {
        name: 'Lavagem Completa',
        description: 'Lavagem detalhada com snow foam e acabamento',
        categoryId: category.id,
        defaultPrice: 150.0,
      },
    });
  }

  let service2 = await prisma.service.findFirst({ where: { name: 'Polimento Técnico' } });
  if (!service2) {
    service2 = await prisma.service.create({
      data: {
        name: 'Polimento Técnico',
        description: 'Correção de pintura e espelhamento',
        categoryId: category.id,
        defaultPrice: 650.0,
      },
    });
  }

  let service3 = await prisma.service.findFirst({ where: { name: 'Vitrificação Cerâmica' } });
  if (!service3) {
    service3 = await prisma.service.create({
      data: {
        name: 'Vitrificação Cerâmica',
        description: 'Proteção 9H',
        categoryId: category.id,
        defaultPrice: 1200.0,
      },
    });
  }

  // Criar ou obter clientes e veículos para faturamento de OS
  let customer1 = await prisma.customer.findFirst({ where: { code: 'CLI-0001' } });
  if (!customer1) {
    customer1 = await prisma.customer.create({
      data: {
        code: 'CLI-0001',
        name: 'Eduardo Silveira',
        phone: '(11) 98111-2233',
        whatsapp: '5511981112233',
        document: '123.456.789-00',
      },
    });
  }

  let vehicle1 = await prisma.vehicle.findFirst({ where: { plate: 'BRA2E19' } });
  if (!vehicle1) {
    vehicle1 = await prisma.vehicle.create({
      data: {
        code: 'CAR-0001',
        plate: 'BRA2E19',
        brand: 'BMW',
        model: '320i M Sport',
        color: 'Preto Safira',
        customerId: customer1.id,
      },
    });
  }

  let customer2 = await prisma.customer.findFirst({ where: { code: 'CLI-0002' } });
  if (!customer2) {
    customer2 = await prisma.customer.create({
      data: {
        code: 'CLI-0002',
        name: 'Camila Fernandes',
        phone: '(11) 97222-3344',
        whatsapp: '5511972223344',
      },
    });
  }

  let vehicle2 = await prisma.vehicle.findFirst({ where: { plate: 'PRM8J26' } });
  if (!vehicle2) {
    vehicle2 = await prisma.vehicle.create({
      data: {
        code: 'CAR-0002',
        plate: 'PRM8J26',
        brand: 'Porsche',
        model: '911 Carrera S',
        color: 'Cinza Giz',
        customerId: customer2.id,
      },
    });
  }

  let customer3 = await prisma.customer.findFirst({ where: { code: 'CLI-0003' } });
  if (!customer3) {
    customer3 = await prisma.customer.create({
      data: {
        code: 'CLI-0003',
        name: 'Marcelo Rezende',
        phone: '(11) 99333-5566',
        whatsapp: '5511993335566',
      },
    });
  }

  let vehicle3 = await prisma.vehicle.findFirst({ where: { plate: 'LUX9A88' } });
  if (!vehicle3) {
    vehicle3 = await prisma.vehicle.create({
      data: {
        code: 'CAR-0003',
        plate: 'LUX9A88',
        brand: 'Toyota',
        model: 'Hilux GR-Sport',
        color: 'Branco Pérola',
        customerId: customer3.id,
      },
    });
  }

  // Data atual de Novembro/2026
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth(); // 10 para Nov

  // Criar Ordens de Serviço faturadas no mês para gerar receita real do Lava Jato
  const existingOrdersCount = await prisma.serviceOrder.count();
  if (existingOrdersCount === 0) {
    const osData = [
      {
        orderNumber: 'OS-0001',
        customer: customer1,
        vehicle: vehicle1,
        services: [{ service: service1, price: 150.0 }],
        finalTotal: 150.0,
        paymentMethod: 'PIX',
        paymentStatus: 'PAGO',
        status: 'ENTREGUE',
        day: 5,
      },
      {
        orderNumber: 'OS-0002',
        customer: customer2,
        vehicle: vehicle2,
        services: [{ service: service3, price: 1200.0 }],
        finalTotal: 1200.0,
        paymentMethod: 'CARTAO_CREDITO',
        paymentStatus: 'PAGO',
        status: 'ENTREGUE',
        day: 8,
      },
      {
        orderNumber: 'OS-0003',
        customer: customer3,
        vehicle: vehicle3,
        services: [
          { service: service1, price: 150.0 },
          { service: service2, price: 650.0 },
        ],
        finalTotal: 800.0,
        paymentMethod: 'PIX',
        paymentStatus: 'PAGO',
        status: 'ENTREGUE',
        day: 12,
      },
      {
        orderNumber: 'OS-0004',
        customer: customer1,
        vehicle: vehicle1,
        services: [{ service: service2, price: 650.0 }],
        finalTotal: 650.0,
        paymentMethod: 'CARTAO_CREDITO',
        paymentStatus: 'PAGO',
        status: 'ENTREGUE',
        day: 16,
      },
      {
        orderNumber: 'OS-0005',
        customer: customer2,
        vehicle: vehicle2,
        services: [{ service: service1, price: 150.0 }],
        finalTotal: 150.0,
        paymentMethod: 'PIX',
        paymentStatus: 'PAGO',
        status: 'ENTREGUE',
        day: 20,
      },
      {
        orderNumber: 'OS-0006',
        customer: customer3,
        vehicle: vehicle3,
        services: [{ service: service3, price: 1200.0 }],
        finalTotal: 1200.0,
        paymentMethod: 'PIX',
        paymentStatus: 'PAGO',
        status: 'ENTREGUE',
        day: 22,
      },
    ];

    for (const item of osData) {
      const entryDate = new Date(y, m, item.day, 10, 0, 0);
      const createdOS = await prisma.serviceOrder.create({
        data: {
          orderNumber: item.orderNumber,
          customerId: item.customer.id,
          vehicleId: item.vehicle.id,
          originalPrice: item.finalTotal,
          adjustedPrice: item.finalTotal,
          discountAmount: 0,
          finalTotal: item.finalTotal,
          paymentMethod: item.paymentMethod,
          paymentStatus: item.paymentStatus,
          status: item.status,
          entryDate,
          finishDate: new Date(y, m, item.day, 15, 0, 0),
          whatsappStatus: 'ENVIADO',
          printStatus: 'IMPRESSO',
        },
      });

      for (const s of item.services) {
        await prisma.serviceOrderItem.create({
          data: {
            serviceOrderId: createdOS.id,
            serviceId: s.service.id,
            originalPrice: s.price,
            adjustedPrice: s.price,
            discount: 0,
            quantity: 1,
          },
        });
      }
    }
    console.log('6 Ordens de Serviço criadas com sucesso!');
  }

  // Limpar e criar despesas realistas do lava jato
  await prisma.expense.deleteMany();

  const expensesData = [
    // 1. DIÁRIAS DOS FUNCIONÁRIOS
    {
      description: 'Diária Operador Carlos (Lavador Principal - Semana 1)',
      category: 'DIARIAS_FUNCIONARIOS',
      amount: 160.0,
      dueDate: new Date(y, m, 7, 18, 0, 0),
      paymentDate: new Date(y, m, 7, 18, 5, 0),
      status: 'PAGO',
      paymentMethod: 'PIX',
      recipientOrSupplier: 'Carlos Mendes (Lavador)',
      notes: 'Diária integral + hora extra de sábado',
    },
    {
      description: 'Diária Operador Marcos (Lavador e Secagem - Semana 1)',
      category: 'DIARIAS_FUNCIONARIOS',
      amount: 150.0,
      dueDate: new Date(y, m, 7, 18, 0, 0),
      paymentDate: new Date(y, m, 7, 18, 10, 0),
      status: 'PAGO',
      paymentMethod: 'PIX',
      recipientOrSupplier: 'Marcos Silva (Lavador)',
    },
    {
      description: 'Diária Operador João (Polimento e Detalhamento Técnico)',
      category: 'DIARIAS_FUNCIONARIOS',
      amount: 220.0,
      dueDate: new Date(y, m, 12, 18, 0, 0),
      paymentDate: new Date(y, m, 12, 18, 15, 0),
      status: 'PAGO',
      paymentMethod: 'PIX',
      recipientOrSupplier: 'João Victor (Detailer)',
      notes: 'Polimento técnico Porsche 911',
    },
    {
      description: 'Diária Equipe Sábado (Carlos, Marcos e Lucas)',
      category: 'DIARIAS_FUNCIONARIOS',
      amount: 450.0,
      dueDate: new Date(y, m, 14, 18, 0, 0),
      paymentDate: new Date(y, m, 14, 18, 30, 0),
      status: 'PAGO',
      paymentMethod: 'PIX',
      recipientOrSupplier: 'Equipe de Lavagem',
    },
    {
      description: 'Diária Operador Lucas (Aspiração e Acabamento)',
      category: 'DIARIAS_FUNCIONARIOS',
      amount: 140.0,
      dueDate: new Date(y, m, 21, 18, 0, 0),
      paymentDate: new Date(y, m, 21, 18, 10, 0),
      status: 'PAGO',
      paymentMethod: 'PIX',
      recipientOrSupplier: 'Lucas Almeida (Operador)',
    },

    // 2. COMPRAS DE INSUMOS DO LAVA JATO
    {
      description: 'Vonixx Shampoo Neutro V-Floc 5L (Galão Concentrado)',
      category: 'PRODUTOS_INSUMOS',
      amount: 189.9,
      dueDate: new Date(y, m, 3, 10, 0, 0),
      paymentDate: new Date(y, m, 3, 10, 15, 0),
      status: 'PAGO',
      paymentMethod: 'CARTAO_CREDITO',
      recipientOrSupplier: 'Estética Sul Distribuidora',
      notes: 'Alto rendimento para 200 lavagens',
    },
    {
      description: 'Vonixx Delet Limpador de Pneus e Borrachas 5L',
      category: 'PRODUTOS_INSUMOS',
      amount: 145.0,
      dueDate: new Date(y, m, 6, 11, 0, 0),
      paymentDate: new Date(y, m, 6, 11, 5, 0),
      status: 'PAGO',
      paymentMethod: 'PIX',
      recipientOrSupplier: 'Detailer Store',
    },
    {
      description: 'Kit 12 Panos de Microfibra 40x60cm 400GSM sem costura',
      category: 'PRODUTOS_INSUMOS',
      amount: 135.0,
      dueDate: new Date(y, m, 10, 14, 0, 0),
      paymentDate: new Date(y, m, 10, 14, 10, 0),
      status: 'PAGO',
      paymentMethod: 'PIX',
      recipientOrSupplier: 'Mercado Automotivo',
    },
    {
      description: 'Desengraxante Alcalino Concentrado 20L (Caixas de Roda e Motor)',
      category: 'PRODUTOS_INSUMOS',
      amount: 240.0,
      dueDate: new Date(y, m, 15, 10, 0, 0),
      paymentDate: new Date(y, m, 15, 10, 0, 0),
      status: 'PAGO',
      paymentMethod: 'BOLETO',
      recipientOrSupplier: 'Química Central Ltda',
    },
    {
      description: 'Cera Líquida Blend Spray Carnaúba & Sílica 500ml (3 frascos)',
      category: 'PRODUTOS_INSUMOS',
      amount: 195.0,
      dueDate: new Date(y, m, 18, 16, 0, 0),
      paymentDate: new Date(y, m, 18, 16, 5, 0),
      status: 'PAGO',
      paymentMethod: 'CARTAO_CREDITO',
      recipientOrSupplier: 'Vonixx Distribuidora',
    },

    // 3. ALUGUEL DO LAVA JATO
    {
      description: 'Aluguel Comercial dos Boxes e Galpão - Ref. Novembro',
      category: 'ALUGUEL',
      amount: 2200.0,
      dueDate: new Date(y, m, 10, 12, 0, 0),
      paymentDate: new Date(y, m, 10, 10, 30, 0),
      status: 'PAGO',
      paymentMethod: 'TRANSFERENCIA',
      recipientOrSupplier: 'Imobiliária & Locadora Alpha',
      notes: 'Contrato comercial anual - Boxes 1 ao 6',
    },

    // 4. CONTAS DE ÁGUA E ENERGIA
    {
      description: 'Conta de Água Sabesp - Consumo Comercial Novembro',
      category: 'ENERGIA_AGUA',
      amount: 480.5,
      dueDate: new Date(y, m, 15, 12, 0, 0),
      paymentDate: new Date(y, m, 14, 15, 0, 0),
      status: 'PAGO',
      paymentMethod: 'BOLETO',
      recipientOrSupplier: 'Sabesp S.A.',
      notes: 'Consumo medidor principal dos lavadores',
    },
    {
      description: 'Conta de Energia Elétrica Enel - Alta Demanda Compressores e Bombas',
      category: 'ENERGIA_AGUA',
      amount: 680.2,
      dueDate: new Date(y, m, 20, 12, 0, 0),
      paymentDate: new Date(y, m, 20, 11, 0, 0),
      status: 'PAGO',
      paymentMethod: 'BOLETO',
      recipientOrSupplier: 'Enel Distribuição',
    },

    // 5. MANUTENÇÃO
    {
      description: 'Revisão Técnica Lavadora Kärcher HD 585 (Troca de Gaxetas e Óleo)',
      category: 'MANUTENCAO',
      amount: 280.0,
      dueDate: new Date(y, m, 11, 15, 0, 0),
      paymentDate: new Date(y, m, 11, 15, 30, 0),
      status: 'PAGO',
      paymentMethod: 'PIX',
      recipientOrSupplier: 'Hidro Mecânica Express',
    },

    // 6. RECEITAS AVULSAS / BALCÃO
    {
      description: 'Venda Balcão: 2x Aromatizantes Little Trees Vanilla Pride',
      category: 'RECEITA_AVULSA',
      amount: 50.0,
      dueDate: new Date(y, m, 8, 17, 0, 0),
      paymentDate: new Date(y, m, 8, 17, 0, 0),
      status: 'PAGO',
      paymentMethod: 'PIX',
      recipientOrSupplier: 'Cliente Avulso Balcão',
    },
    {
      description: 'Venda Balcão: 1x Cera Spray Vonixx 500ml',
      category: 'RECEITA_AVULSA',
      amount: 75.0,
      dueDate: new Date(y, m, 19, 16, 0, 0),
      paymentDate: new Date(y, m, 19, 16, 0, 0),
      status: 'PAGO',
      paymentMethod: 'DINHEIRO',
      recipientOrSupplier: 'Cliente Avulso Balcão',
    },
  ];

  for (const exp of expensesData) {
    await prisma.expense.create({
      data: {
        description: exp.description,
        category: exp.category,
        amount: exp.amount,
        dueDate: exp.dueDate,
        paymentDate: exp.paymentDate,
        status: exp.status,
        paymentMethod: exp.paymentMethod,
        recipientOrSupplier: exp.recipientOrSupplier,
        notes: exp.notes || null,
        createdById: user.id,
      },
    });
  }

  console.log(`${expensesData.length} Lançamentos financeiros criados com sucesso!`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
