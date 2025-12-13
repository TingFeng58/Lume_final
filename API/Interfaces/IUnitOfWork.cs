using API.Data;

namespace API.Interfaces;

public interface IUnitOfWork
{
    IUserRepository UserRepository {get;}
    IMessageRepository MessageRepository {get;}
    LikesRepository LikesRepository {get;}
    IPhotoRepository PhotoRepository {get;}
    IReportRepository ReportRepository {get;}
    IBlockRepository BlockRepository {get;}
    IUnsuspendRequestRepository UnsuspendRequestRepository {get;}
    Task<bool> Complete();
    bool HasChanges();
}