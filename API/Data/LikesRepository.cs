using API.DTOs;
using API.Entities;
using API.Extensions;
using API.Helpers;
using API.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace API.Data
{
    public class LikesRepository : ILikesRespository
    {
        private readonly DataContext _context;

        public LikesRepository(DataContext context)
        {
            _context = context;
        }

        public async Task<UserLike> GetUserLike(int sourceUserId, int targetUserId)
        {
            return await _context.Likes.FindAsync(sourceUserId, targetUserId);
        }

        public async Task<PagedList<LikeDto>> GetUserLikes(LikesParams likesParams)
        {
            var users = _context.Users.OrderBy(u => u.UserName).AsQueryable();
            var likes = _context.Likes.AsQueryable();

            if(likesParams.Predicate == "liked")
            {
                likes = likes.Where(like => like.SourceUserId == likesParams.UserId);
                users = likes.Select(like => like.TargetUser);
            }
            else if(likesParams.Predicate == "likedBy")
            {
                likes = likes.Where(like => like.TargetUserId == likesParams.UserId);
                users = likes.Select(like => like.SourceUser);
            }
            else if(likesParams.Predicate == "mutual")
            {
                // Find users where both parties like each other
                // Get users I have liked
                var usersILiked = _context.Likes
                    .Where(like => like.SourceUserId == likesParams.UserId)
                    .Select(like => like.TargetUserId)
                    .ToList();
                
                // Get users who have liked me
                var usersWhoLikedMe = _context.Likes
                    .Where(like => like.TargetUserId == likesParams.UserId)
                    .Select(like => like.SourceUserId)
                    .ToList();
                
                // Find intersection: users who I liked AND who liked me (mutual matches)
                var mutualUserIds = usersILiked.Intersect(usersWhoLikedMe).ToList();
                
                // Query users with mutual matches, excluding current user
                if(mutualUserIds.Any())
                {
                    users = _context.Users
                        .Where(u => mutualUserIds.Contains(u.Id) && u.Id != likesParams.UserId)
                        .OrderBy(u => u.UserName);
                }
                else
                {
                    // Return empty query if no mutual matches
                    users = _context.Users.Where(u => false);
                }
            }

            var likedUsers = users.Select(user => new LikeDto
            {
                UserName = user.UserName,
                KnownAs = user.KnownAs,
                Age = user.DateOfBirth.CalculateAge(),
                PhotoUrl = user.Photos.FirstOrDefault(x => x.IsMain).Url,
                City = user.City,
                Id = user.Id
            });

            return await PagedList<LikeDto>.CreateAsync(likedUsers, likesParams.PageNumber, likesParams.PageSize);
        }

        public async Task<bool> CheckMutualLike(int userId1, int userId2)
        {
            var user1LikedUser2 = await _context.Likes
                .AnyAsync(like => like.SourceUserId == userId1 && like.TargetUserId == userId2);
            
            var user2LikedUser1 = await _context.Likes
                .AnyAsync(like => like.SourceUserId == userId2 && like.TargetUserId == userId1);
            
            return user1LikedUser2 && user2LikedUser1;
        }

        public async Task<bool> CheckUserLike(int sourceUserId, int targetUserId)
        {
            return await _context.Likes
                .AnyAsync(like => like.SourceUserId == sourceUserId && like.TargetUserId == targetUserId);
        }

        public async Task<AppUser> GetUserWithLikes(int userId)
        {
            return await _context.Users
                .Include(x => x.LikedUsers)
                .FirstOrDefaultAsync(x => x.Id == userId);
        }

        public async Task<bool> DeleteUserLike(int sourceUserId, int targetUserId)
        {
            var userLike = await _context.Likes.FindAsync(sourceUserId, targetUserId);
            if(userLike == null) return false;

            _context.Likes.Remove(userLike);
            return await _context.SaveChangesAsync() > 0;
        }
    }
}