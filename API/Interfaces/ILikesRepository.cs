using API.DTOs;
using API.Entities;
using API.Helpers;

namespace API.Interfaces
{
    public interface ILikesRespository
    {
        Task<UserLike> GetUserLike(int sourceUserId, int targetUserId);
        Task<AppUser> GetUserWithLikes(int userId);
        Task<PagedList<LikeDto>> GetUserLikes(LikesParams likesParams);
        Task<bool> CheckMutualLike(int userId1, int userId2);
        Task<bool> CheckUserLike(int sourceUserId, int targetUserId);
        Task<bool> DeleteUserLike(int sourceUserId, int targetUserId);
    }
}