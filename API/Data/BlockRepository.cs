using API.Entities;
using API.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace API.Data
{
    public class BlockRepository : IBlockRepository
    {
        private readonly DataContext _context;

        public BlockRepository(DataContext context)
        {
            _context = context;
        }

        public async Task<bool> BlockUserAsync(int blockerId, int blockedUserId)
        {
            if (blockerId == blockedUserId)
                return false;

            // Check if already blocked
            var existingBlock = await _context.UserBlocks
                .FirstOrDefaultAsync(ub => ub.BlockerId == blockerId && ub.BlockedUserId == blockedUserId);

            if (existingBlock != null)
                return true; // Already blocked

            var block = new UserBlock
            {
                BlockerId = blockerId,
                BlockedUserId = blockedUserId,
                CreatedAt = DateTime.UtcNow
            };

            _context.UserBlocks.Add(block);
            return true; // Let UnitOfWork handle saving
        }

        public async Task<bool> UnblockUserAsync(int blockerId, int blockedUserId)
        {
            var block = await _context.UserBlocks
                .FirstOrDefaultAsync(ub => ub.BlockerId == blockerId && ub.BlockedUserId == blockedUserId);

            if (block == null)
                return false;

            _context.UserBlocks.Remove(block);
            return true; // Let UnitOfWork handle saving
        }

        public async Task<bool> IsBlockedAsync(int userId1, int userId2)
        {
            return await _context.UserBlocks
                .AnyAsync(ub => 
                    (ub.BlockerId == userId1 && ub.BlockedUserId == userId2) ||
                    (ub.BlockerId == userId2 && ub.BlockedUserId == userId1));
        }

        public async Task<List<int>> GetBlockedUserIdsAsync(int userId)
        {
            return await _context.UserBlocks
                .Where(ub => ub.BlockerId == userId)
                .Select(ub => ub.BlockedUserId)
                .ToListAsync();
        }

        public async Task<List<int>> GetBlockerUserIdsAsync(int userId)
        {
            return await _context.UserBlocks
                .Where(ub => ub.BlockedUserId == userId)
                .Select(ub => ub.BlockerId)
                .ToListAsync();
        }

        public async Task<bool> HideUserAsync(int userId, int hiddenUserId)
        {
            if (userId == hiddenUserId)
                return false;

            // Check if already hidden
            var existingHide = await _context.UserHides
                .FirstOrDefaultAsync(uh => uh.UserId == userId && uh.HiddenUserId == hiddenUserId);

            if (existingHide != null)
                return true; // Already hidden

            var hide = new UserHide
            {
                UserId = userId,
                HiddenUserId = hiddenUserId,
                CreatedAt = DateTime.UtcNow
            };

            _context.UserHides.Add(hide);
            return true; // Let UnitOfWork handle saving
        }

        public async Task<bool> UnhideUserAsync(int userId, int hiddenUserId)
        {
            var hide = await _context.UserHides
                .FirstOrDefaultAsync(uh => uh.UserId == userId && uh.HiddenUserId == hiddenUserId);

            if (hide == null)
                return false;

            _context.UserHides.Remove(hide);
            return true; // Let UnitOfWork handle saving
        }

        public async Task<bool> IsHiddenAsync(int userId, int hiddenUserId)
        {
            return await _context.UserHides
                .AnyAsync(uh => uh.UserId == userId && uh.HiddenUserId == hiddenUserId);
        }

        public async Task<List<int>> GetHiddenUserIdsAsync(int userId)
        {
            return await _context.UserHides
                .Where(uh => uh.UserId == userId)
                .Select(uh => uh.HiddenUserId)
                .ToListAsync();
        }

        public async Task<List<UserBlock>> GetBlockedUsersAsync(int userId)
        {
            return await _context.UserBlocks
                .Where(ub => ub.BlockerId == userId)
                .Include(ub => ub.BlockedUser)
                .OrderByDescending(ub => ub.CreatedAt)
                .ToListAsync();
        }
    }
}

