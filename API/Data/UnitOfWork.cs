using API.Interfaces;
using AutoMapper;

namespace API.Data
{
    public class UnitOfWork : IUnitOfWork
    {
        private readonly DataContext _context;
        private readonly IMapper _mapper;
        private readonly IMatchmakingService _matchmakingService;

        public UnitOfWork(DataContext context, IMapper mapper, IMatchmakingService matchmakingService = null)
        {
            _context = context;
            _mapper = mapper;
            _matchmakingService = matchmakingService;
        }

        public IUserRepository UserRepository => new UserRepository(_context, _mapper, _matchmakingService);

        public IMessageRepository MessageRepository => new MessageRepository(_context, _mapper);

        public LikesRepository LikesRepository => new LikesRepository(_context);

        public IPhotoRepository PhotoRepository => new PhotoRepository(_context);

        public IReportRepository ReportRepository => new ReportRepository(_context);

        public IBlockRepository BlockRepository => new BlockRepository(_context);

        public IUnsuspendRequestRepository UnsuspendRequestRepository => new UnsuspendRequestRepository(_context, _mapper);

        public async Task<bool> Complete()
        {
            try
            {
                var result = await _context.SaveChangesAsync();
                return result > 0;
            }
            catch (Exception ex)
            {
                // Log the exception for debugging
                throw new Exception($"Error saving changes: {ex.Message}", ex);
            }
        }

        public bool HasChanges()
        {
            return _context.ChangeTracker.HasChanges();
        }
    }
}