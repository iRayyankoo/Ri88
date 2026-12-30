async function main() {
    const email = process.env.TARGET_USER_EMAIL || process.argv[2];
    if (!email) {
        console.error('Usage: TARGET_USER_EMAIL=... node scripts/upgrade-user.js <email>');
        process.exit(1);
    }

    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();

    try {
        const user = await prisma.user.update({
            where: { email },
            data: {
                role: 'ADMIN',
                isPro: true,
                credits: 999999
            }
        });

        console.log('User upgraded successfully:', user.email, 'Role:', user.role);

        // Also make sure they are OWNER of all their workspaces
        const workspaceMembers = await prisma.workspaceMember.updateMany({
            where: { userId: user.id },
            data: {
                role: 'OWNER'
            }
        });

        console.log('Updated', workspaceMembers.count, 'workspace memberships to OWNER');
    } catch (error) {
        console.error('Error updating user:', error);
    } finally {
        await prisma.$disconnect();
    }
}

main();
