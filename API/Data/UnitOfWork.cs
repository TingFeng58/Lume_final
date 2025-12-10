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

        public async Task<bool> Complete()
        {
            return await _context.SaveChangesAsync() > 0;
        }

        public bool HasChanges()
        {
            return _context.ChangeTracker.HasChanges();
        }
    }
}