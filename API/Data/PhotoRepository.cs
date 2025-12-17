using API.Entities;
using API.Interfaces;
using Microsoft.EntityFrameworkCore;
namespace API.Data;
public class PhotoRepository(DataContext context) : IPhotoRepository
{
    public async Task<Photo> GetPhotoById(int id)
    {
        return await context.Photos
                .IgnoreQueryFilters()
                .SingleOrDefaultAsync(x => x.Id == id);
    }

    public async Task<IEnumerable<PhotoForApprovalDto>> GetUnapprovedPhotos()
    {
        return await context.Photos
                .IgnoreQueryFilters()
                .Where(p => p.IsApproved == false)
                .Include(p => p.AppUser)
                .ThenInclude(u => u.Photos)
                .Select(u => new PhotoForApprovalDto
                {
                    Id = u.Id,
                    Username = u.AppUser.UserName,
                    UserId = u.AppUserId,
                    Url = u.Url,
                    UserPhotoUrl = u.AppUser.Photos.Where(p => p.IsMain && p.IsApproved).Select(p => p.Url).FirstOrDefault(),
                    IsApproved = u.IsApproved,
                    UploadedAt = u.DateAdded,
                    FaceSimilarityScore = u.FaceSimilarityScore,
                    VerificationStatus = u.VerificationStatus,
                    HasFaceDetected = u.HasFaceDetected,
                    ReferenceFaceUrl = u.AppUser.ReferenceFaceUrl
                }).ToListAsync();
    }

    public void RemovePhoto(Photo photo)
    {
        context.Photos.Remove(photo);
    }
}