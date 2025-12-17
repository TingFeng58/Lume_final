using API.DTOs;
using API.Helpers;
using API.Interfaces;
using AutoMapper;
using AutoMapper.QueryableExtensions;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;


namespace API.Data
{
    public class UserRepository : IUserRepository
    {
        private readonly DataContext _context;
        private readonly IMapper _mapper;
        private readonly IMatchmakingService _matchmakingService;

        public UserRepository(DataContext context, IMapper mapper, IMatchmakingService matchmakingService = null)
        {
            _context = context;
            _mapper = mapper;
            _matchmakingService = matchmakingService;
        }

        public async Task<MemberDto> GetMemberAsync(string username, bool isCurrentUser)
        {
            var query = _context.Users
                .Where(x => x.UserName == username)
                .ProjectTo<MemberDto>(_mapper.ConfigurationProvider)
                .AsQueryable();

            if (isCurrentUser) query = query.IgnoreQueryFilters();

            return await query.FirstOrDefaultAsync();
        }

        public async Task<PagedList<MemberDto>> GetMembersAsync(UserParams userParams)
        {
            var query = _context.Users.AsQueryable();

            // Always exclude current user
            if (!string.IsNullOrEmpty(userParams.CurrentUsername))
            {
                query = query.Where(u => u.UserName != userParams.CurrentUsername);
            }

            // Always filter by opposite gender
            if (!string.IsNullOrEmpty(userParams.Gender))
            {
                query = query.Where(u => u.Gender == userParams.Gender);
            }

            var minDob = DateOnly.FromDateTime(DateTime.Today.AddYears(-userParams.MaxAge - 1));
            var maxDob = DateOnly.FromDateTime(DateTime.Today.AddYears(-userParams.MinAge));

            query = query.Where(u => u.DateOfBirth >= minDob && u.DateOfBirth <= maxDob);

            // Filter by relationship goal or verified status if provided
            if (!string.IsNullOrEmpty(userParams.Goal))
            {
                if (userParams.Goal == "verified")
                {
                    // Filter by verified status
                    query = query.Where(u => u.IsVerified == true);
                }
                else
                {
                    // Filter by relationship goal
                    string relationshipGoal = userParams.Goal switch
                    {
                        "long-term" => "Long-term partner",
                        "short-term" => "Short-term fun",
                        "friends" => "New friends",
                        _ => userParams.Goal
                    };
                    query = query.Where(u => u.RelationshipGoal == relationshipGoal);
                }
            }

            // Filter by EnableDiscovery if needed
            query = query.Where(u => u.EnableDiscovery);

            // Filter by interests/hobbies if provided
            if (userParams.Interests != null && userParams.Interests.Any())
            {
                // Collect matching user IDs for each interest category
                var matchingUserIds = new HashSet<int>();
                
                foreach (var interest in userParams.Interests)
                {
                    var interestLower = interest.ToLower();
                    var currentMatches = new List<int>();
                    
                    if (interestLower == "travel")
                    {
                        currentMatches = await query
                            .Where(u => (!string.IsNullOrEmpty(u.Interests) && u.Interests.ToLower().Contains("travel")) ||
                                       (!string.IsNullOrEmpty(u.PassionsJson) && u.PassionsJson.ToLower().Contains("travel")))
                            .Select(u => u.Id)
                            .ToListAsync();
                    }
                    else if (interestLower == "sporty")
                    {
                        currentMatches = await query
                            .Where(u => (!string.IsNullOrEmpty(u.Interests) && (
                                u.Interests.ToLower().Contains("fitness") || u.Interests.ToLower().Contains("running") ||
                                u.Interests.ToLower().Contains("soccer") || u.Interests.ToLower().Contains("basketball") ||
                                u.Interests.ToLower().Contains("tennis") || u.Interests.ToLower().Contains("swimming") ||
                                u.Interests.ToLower().Contains("cycling") || u.Interests.ToLower().Contains("hiking") ||
                                u.Interests.ToLower().Contains("sports") || u.Interests.ToLower().Contains("workout") ||
                                u.Interests.ToLower().Contains("gym") || u.Interests.ToLower().Contains("exercise"))) ||
                                (!string.IsNullOrEmpty(u.PassionsJson) && (
                                u.PassionsJson.ToLower().Contains("fitness") || u.PassionsJson.ToLower().Contains("running") ||
                                u.PassionsJson.ToLower().Contains("soccer") || u.PassionsJson.ToLower().Contains("basketball") ||
                                u.PassionsJson.ToLower().Contains("tennis") || u.PassionsJson.ToLower().Contains("swimming") ||
                                u.PassionsJson.ToLower().Contains("cycling") || u.PassionsJson.ToLower().Contains("hiking") ||
                                u.PassionsJson.ToLower().Contains("sports") || u.PassionsJson.ToLower().Contains("workout") ||
                                u.PassionsJson.ToLower().Contains("gym") || u.PassionsJson.ToLower().Contains("exercise"))))
                            .Select(u => u.Id)
                            .ToListAsync();
                    }
                    else if (interestLower == "date night")
                    {
                        currentMatches = await query
                            .Where(u => (!string.IsNullOrEmpty(u.Interests) && (
                                u.Interests.ToLower().Contains("date night") || u.Interests.ToLower().Contains("dating") ||
                                u.Interests.ToLower().Contains("romance") || u.Interests.ToLower().Contains("romantic"))) ||
                                (!string.IsNullOrEmpty(u.PassionsJson) && (
                                u.PassionsJson.ToLower().Contains("date night") || u.PassionsJson.ToLower().Contains("dating") ||
                                u.PassionsJson.ToLower().Contains("romance") || u.PassionsJson.ToLower().Contains("romantic"))))
                            .Select(u => u.Id)
                            .ToListAsync();
                    }
                    else if (interestLower == "foodies")
                    {
                        currentMatches = await query
                            .Where(u => (!string.IsNullOrEmpty(u.Interests) && (
                                u.Interests.ToLower().Contains("cooking") || u.Interests.ToLower().Contains("food") ||
                                u.Interests.ToLower().Contains("food tours") || u.Interests.ToLower().Contains("foodie") ||
                                u.Interests.ToLower().Contains("restaurants") || u.Interests.ToLower().Contains("cuisine") ||
                                u.Interests.ToLower().Contains("culinary") || u.Interests.ToLower().Contains("chef"))) ||
                                (!string.IsNullOrEmpty(u.PassionsJson) && (
                                u.PassionsJson.ToLower().Contains("cooking") || u.PassionsJson.ToLower().Contains("food") ||
                                u.PassionsJson.ToLower().Contains("food tours") || u.PassionsJson.ToLower().Contains("foodie") ||
                                u.PassionsJson.ToLower().Contains("restaurants") || u.PassionsJson.ToLower().Contains("cuisine") ||
                                u.PassionsJson.ToLower().Contains("culinary") || u.PassionsJson.ToLower().Contains("chef"))))
                            .Select(u => u.Id)
                            .ToListAsync();
                    }
                    else if (interestLower == "music lovers")
                    {
                        currentMatches = await query
                            .Where(u => (!string.IsNullOrEmpty(u.Interests) && (
                                u.Interests.ToLower().Contains("music") || u.Interests.ToLower().Contains("musician") ||
                                u.Interests.ToLower().Contains("concerts") || u.Interests.ToLower().Contains("spotify") ||
                                u.Interests.ToLower().Contains("music lover") || u.Interests.ToLower().Contains("singing") ||
                                u.Interests.ToLower().Contains("guitar") || u.Interests.ToLower().Contains("piano"))) ||
                                (!string.IsNullOrEmpty(u.PassionsJson) && (
                                u.PassionsJson.ToLower().Contains("music") || u.PassionsJson.ToLower().Contains("musician") ||
                                u.PassionsJson.ToLower().Contains("concerts") || u.PassionsJson.ToLower().Contains("spotify") ||
                                u.PassionsJson.ToLower().Contains("music lover") || u.PassionsJson.ToLower().Contains("singing") ||
                                u.PassionsJson.ToLower().Contains("guitar") || u.PassionsJson.ToLower().Contains("piano"))))
                            .Select(u => u.Id)
                            .ToListAsync();
                    }
                    else if (interestLower == "gamers")
                    {
                        currentMatches = await query
                            .Where(u => (!string.IsNullOrEmpty(u.Interests) && (
                                u.Interests.ToLower().Contains("gaming") || u.Interests.ToLower().Contains("gamers") ||
                                u.Interests.ToLower().Contains("video games") || u.Interests.ToLower().Contains("esports") ||
                                u.Interests.ToLower().Contains("gaming pc") || u.Interests.ToLower().Contains("console gaming") ||
                                u.Interests.ToLower().Contains("gamer"))) ||
                                (!string.IsNullOrEmpty(u.PassionsJson) && (
                                u.PassionsJson.ToLower().Contains("gaming") || u.PassionsJson.ToLower().Contains("gamers") ||
                                u.PassionsJson.ToLower().Contains("video games") || u.PassionsJson.ToLower().Contains("esports") ||
                                u.PassionsJson.ToLower().Contains("gaming pc") || u.PassionsJson.ToLower().Contains("console gaming") ||
                                u.PassionsJson.ToLower().Contains("gamer"))))
                            .Select(u => u.Id)
                            .ToListAsync();
                    }
                    else if (interestLower == "pet lover")
                    {
                        currentMatches = await query
                            .Where(u => !string.IsNullOrEmpty(u.Pets) ||
                                (!string.IsNullOrEmpty(u.Interests) && (
                                u.Interests.ToLower().Contains("pet lover") || u.Interests.ToLower().Contains("dogs") ||
                                u.Interests.ToLower().Contains("cats") || u.Interests.ToLower().Contains("animals") ||
                                u.Interests.ToLower().Contains("pets") || u.Interests.ToLower().Contains("dog") ||
                                u.Interests.ToLower().Contains("cat"))) ||
                                (!string.IsNullOrEmpty(u.PassionsJson) && (
                                u.PassionsJson.ToLower().Contains("pet lover") || u.PassionsJson.ToLower().Contains("dogs") ||
                                u.PassionsJson.ToLower().Contains("cats") || u.PassionsJson.ToLower().Contains("animals") ||
                                u.PassionsJson.ToLower().Contains("pets") || u.PassionsJson.ToLower().Contains("dog") ||
                                u.PassionsJson.ToLower().Contains("cat"))))
                            .Select(u => u.Id)
                            .ToListAsync();
                    }
                    
                    foreach (var id in currentMatches)
                    {
                        matchingUserIds.Add(id);
                    }
                }
                
                // Filter query to only include matching users (OR logic: matches any selected interest)
                if (matchingUserIds.Any())
                {
                    query = query.Where(u => matchingUserIds.Contains(u.Id));
                }
                else
                {
                    // No matches found, return empty result
                    query = query.Where(u => false);
                }
            }

            // Exclude users that the current user has already liked, blocked, or hidden
            if (!string.IsNullOrEmpty(userParams.CurrentUsername))
            {
                var currentUser = await _context.Users
                    .Where(u => u.UserName == userParams.CurrentUsername)
                    .FirstOrDefaultAsync();
                
                if (currentUser != null)
                {
                    // Get list of user IDs that current user has liked
                    var likedUserIds = await _context.Likes
                        .Where(l => l.SourceUserId == currentUser.Id)
                        .Select(l => l.TargetUserId)
                        .ToListAsync();
                    
                    // Exclude users that current user has liked
                    if (likedUserIds.Any())
                    {
                        query = query.Where(u => !likedUserIds.Contains(u.Id));
                    }

                    // Get list of user IDs that current user has blocked or been blocked by
                    var blockedUserIds = await _context.UserBlocks
                        .Where(ub => ub.BlockerId == currentUser.Id || ub.BlockedUserId == currentUser.Id)
                        .Select(ub => ub.BlockerId == currentUser.Id ? ub.BlockedUserId : ub.BlockerId)
                        .ToListAsync();

                    // Exclude blocked users (bidirectional blocking)
                    if (blockedUserIds.Any())
                    {
                        query = query.Where(u => !blockedUserIds.Contains(u.Id));
                    }

                    // Get list of user IDs that current user has hidden (only affects discover feed)
                    var hiddenUserIds = await _context.UserHides
                        .Where(uh => uh.UserId == currentUser.Id)
                        .Select(uh => uh.HiddenUserId)
                        .ToListAsync();

                    // Exclude hidden users from discover feed
                    if (hiddenUserIds.Any())
                    {
                        query = query.Where(u => !hiddenUserIds.Contains(u.Id));
                    }
                }
            }

            // Apply discovery preference sorting
            if (!string.IsNullOrEmpty(userParams.DiscoveryPreference) && userParams.DiscoveryPreference == "recent")
            {
                // Recently Active: prioritize by LastActive timestamp
                query = query.OrderByDescending(u => u.LastActive);
            }
            else if (!string.IsNullOrEmpty(userParams.DiscoveryPreference) && userParams.DiscoveryPreference == "balanced")
            {
                // Balanced Recommendations: use K-Means clustering for smart matchmaking
                if (_matchmakingService != null && _matchmakingService.IsModelReady && !string.IsNullOrEmpty(userParams.CurrentUsername))
                {
                    var currentUser = await _context.Users
                        .Where(u => u.UserName == userParams.CurrentUsername)
                        .FirstOrDefaultAsync();

                    if (currentUser != null)
                    {
                        // Get all potential matches as list to calculate compatibility scores
                        var potentialMatches = await query
                            .AsNoTracking()
                            .ProjectTo<MemberDto>(_mapper.ConfigurationProvider)
                            .ToListAsync();

                        // Calculate compatibility scores for each match
                        var matchesWithScores = new List<(MemberDto Member, double Score)>();
                        
                        foreach (var match in potentialMatches)
                        {
                            var matchUser = await _context.Users.FindAsync(match.Id);
                            if (matchUser != null)
                            {
                                var score = await _matchmakingService.CalculateCompatibilityScoreAsync(currentUser.Id, matchUser.Id);
                                matchesWithScores.Add((match, score));
                            }
                        }

                        // Sort by compatibility score (descending) and return paginated results
                        var sortedMatches = matchesWithScores
                            .OrderByDescending(x => x.Score)
                            .Select(x => x.Member)
                            .ToList();

                        return PagedList<MemberDto>.CreateFromList(
                            sortedMatches,
                            userParams.PageNumber,
                            userParams.PageSize
                        );
                    }
                }

                // Fallback to default ordering if ML service unavailable
                query = userParams.OrderBy switch
                {
                    "created" => query.OrderByDescending(u => u.Created),
                    _ => query.OrderByDescending(u => u.LastActive),
                };
            }
            else
            {
                // Default algorithm (OrderBy)
                query = userParams.OrderBy switch
                {
                    "created" => query.OrderByDescending(u => u.Created),
                    _ => query.OrderByDescending(u => u.LastActive),
                };
            }   

            return await PagedList<MemberDto>.CreateAsync(
                query.AsNoTracking().ProjectTo<MemberDto>(_mapper.ConfigurationProvider), 
                userParams.PageNumber, 
                userParams.PageSize
            );
        }

        public Task<MemberDto> GetMemberByIdAsync(int id)
        {
            throw new NotImplementedException();
        }

        public async Task<MemberDto> GetMemberByNameAsync(string username)
        {
            return await _context.Users
                .Where(x => x.UserName == username)
                .ProjectTo<MemberDto>(_mapper.ConfigurationProvider)
                .SingleOrDefaultAsync();
        }

        public async Task<AppUser> GetUserByIdAsync(int id)
        {
            return await _context.Users.FindAsync(id);
        }

        public async Task<AppUser> GetUserByUsernameAsync(string username)
        {
            return await _context.Users
                .Include(p => p.Photos)
                .SingleOrDefaultAsync(x => x.UserName == username);
        }

        /// <summary>
        /// Gets a user with ALL photos, including unapproved ones.
        /// Use this when a user is managing their own photos.
        /// </summary>
        public async Task<AppUser> GetUserWithAllPhotosAsync(string username)
        {
            return await _context.Users
                .Include(p => p.Photos)
                .IgnoreQueryFilters()
                .SingleOrDefaultAsync(x => x.UserName == username);
        }

        public async Task<IEnumerable<AppUser>> GetUsersAsync()
        {
            return await _context.Users
                .Include(p => p.Photos)
                .ToListAsync();
        }

        public void Update(AppUser user)
        {
            _context.Entry(user).State = EntityState.Modified;
        }

        public async Task<string> GetUserGender(string username)
        {
            return await _context.Users
                .Where(x => x.UserName == username)
                .Select(x => x.Gender)
                .FirstOrDefaultAsync();
        }

        public async Task<AppUser> GetUserByPhotoId(int photoId)
        {
            return await _context.Users
                .Include(p => p.Photos)
                .IgnoreQueryFilters()
                .Where(p => p.Photos.Any(p => p.Id == photoId))
                .FirstOrDefaultAsync();
        }

        private bool CheckPassionsContains(string passionsJson, string interest)
        {
            try
            {
                var passions = JsonSerializer.Deserialize<List<string>>(passionsJson);
                return passions != null && passions.Any(p => p.Contains(interest, StringComparison.OrdinalIgnoreCase));
            }
            catch
            {
                return false;
            }
        }

        private bool MatchesInterestCategory(AppUser user, string interestCategory)
        {
            var interestsLower = (user.Interests ?? "").ToLower();
            var passionsJson = user.PassionsJson ?? "";
            
            switch (interestCategory.ToLower())
            {
                case "travel":
                    return interestsLower.Contains("travel") || CheckPassionsContains(passionsJson, "travel");
                
                case "sporty":
                    var sportKeywords = new[] { "fitness", "running", "soccer", "basketball", "tennis", "swimming", "cycling", "hiking", "sports", "workout", "gym", "exercise" };
                    return sportKeywords.Any(keyword => interestsLower.Contains(keyword) || CheckPassionsContains(passionsJson, keyword));
                
                case "date night":
                    var dateKeywords = new[] { "date night", "dating", "romance", "romantic" };
                    return dateKeywords.Any(keyword => interestsLower.Contains(keyword) || CheckPassionsContains(passionsJson, keyword));
                
                case "foodies":
                    var foodKeywords = new[] { "cooking", "food", "food tours", "foodie", "restaurants", "cuisine", "culinary", "chef" };
                    return foodKeywords.Any(keyword => interestsLower.Contains(keyword) || CheckPassionsContains(passionsJson, keyword));
                
                case "music lovers":
                    var musicKeywords = new[] { "music", "musician", "concerts", "spotify", "music lover", "singing", "guitar", "piano" };
                    return musicKeywords.Any(keyword => interestsLower.Contains(keyword) || CheckPassionsContains(passionsJson, keyword));
                
                case "gamers":
                    var gamingKeywords = new[] { "gaming", "gamers", "video games", "esports", "gaming pc", "console gaming", "gamer" };
                    return gamingKeywords.Any(keyword => interestsLower.Contains(keyword) || CheckPassionsContains(passionsJson, keyword));
                
                case "pet lover":
                    var petKeywords = new[] { "pet lover", "dogs", "cats", "animals", "pets", "dog", "cat" };
                    return (!string.IsNullOrEmpty(user.Pets)) || 
                           petKeywords.Any(keyword => interestsLower.Contains(keyword) || CheckPassionsContains(passionsJson, keyword));
                
                default:
                    return false;
            }
        }
    }
}