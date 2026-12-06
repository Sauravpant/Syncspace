import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const alice = await prisma.user.upsert({
    where: { githubId: 'seed-alice' },
    update: { username: 'seed-alice' },
    create: { githubId: 'seed-alice', username: 'seed-alice', name: 'Alice Seed', email: 'alice@example.com' },
  });
  const bob = await prisma.user.upsert({
    where: { githubId: 'seed-bob' },
    update: { username: 'seed-bob' },
    create: { githubId: 'seed-bob', username: 'seed-bob', name: 'Bob Seed', email: 'bob@example.com' },
  });

  // Reset seed documents so the script is re-runnable.
  await prisma.document.deleteMany({ where: { ownerId: { in: [alice.id, bob.id] } } });

  const roadmap = await prisma.document.create({
    data: { title: 'Product Roadmap', preview: 'Q1 goals and milestones...', ownerId: alice.id },
  });
  await prisma.document.create({
    data: { title: 'Meeting Notes', preview: 'Weekly sync notes...', ownerId: alice.id, isPublic: true },
  });
  const spec = await prisma.document.create({
    data: { title: 'API Spec', preview: 'Endpoints and payloads...', ownerId: bob.id },
  });

  await prisma.collaborator.createMany({
    data: [
      { userId: bob.id, documentId: roadmap.id, role: 'EDITOR' },
      { userId: alice.id, documentId: spec.id, role: 'VIEWER' },
    ],
  });

  const thread = await prisma.comment.create({
    data: { content: 'Can we move this to Q2?', documentId: roadmap.id, authorId: bob.id },
  });
  await prisma.comment.create({
    data: { content: 'Agreed.', documentId: roadmap.id, authorId: alice.id, parentId: thread.id },
  });

  console.log('Seeded 2 users, 3 documents, 2 collaborators, 2 comments');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
