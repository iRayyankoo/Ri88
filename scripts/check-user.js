async function checkUser() {
    const email = process.env.TARGET_USER_EMAIL || process.argv[2];
    if (!email) {
        console.error('Usage: TARGET_USER_EMAIL=... node scripts/check-user.js <email>');
        process.exit(1);
    }

    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();

    try {
        const user = await prisma.user.findUnique({
            where: { email },
            include: {
                workspaceMembers: {
                    include: {
                        workspace: true
                    }
                }
            }
        });

        console.log('USER DATA:');
        console.log(JSON.stringify(user, null, 2));
    } finally {
        await prisma.$disconnect();
    }
}

checkUser().catch((e) => console.error(e));
