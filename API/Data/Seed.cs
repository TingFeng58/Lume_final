
using System.Text.Json;
using API.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace API.Data
{
    public class Seed
    {
        public static async Task SeedUsers(DataContext context, UserManager<AppUser> userManager, RoleManager<AppRole> roleManager)
        {
            // 1. Clear existing data
            // We use raw SQL to ensure everything is wiped cleanly including sequences
            if (await userManager.Users.AnyAsync())
            {
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [UnsuspendRequests]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [PhotoRejections]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [MessageReactions]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [UserBlocks]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [UserHides]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [AspNetUserRoles]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [Connections]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [Messages]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [Likes]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [Reports]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [Photos]");
                await context.Database.ExecuteSqlRawAsync("DELETE FROM [AspNetUsers]");
                try {
                    await context.Database.ExecuteSqlRawAsync("DELETE FROM sqlite_sequence WHERE name='AspNetUsers'");
                } catch { /* Ignore if table doesn't exist */ }
            }

            // 2. Setup Roles
            var roles = new List<AppRole>
            {
                new AppRole{Name = "Member"},
                new AppRole{Name = "Admin"}
            };

            foreach (var role in roles)
            {
                await roleManager.CreateAsync(role);
            }


            // 3. Data Banks for Random Generation
            var random = new Random();

            var maleNames = new[] { "Aiden", "Liam", "Noah", "Oliver", "Elijah", "James", "William", "Benjamin", "Lucas", "Henry", "Theodore", "Jack", "Levi", "Alexander", "Jackson", "Mateo", "Daniel", "Michael", "Mason", "Sebastian", "Ethan", "Logan", "Owen", "Samuel", "Jacob" };
            var femaleNames = new[] { "Sophia", "Emma", "Ava", "Olivia", "Isabella", "Mia", "Amelia", "Harper", "Evelyn", "Abigail", "Emily", "Ella", "Elizabeth", "Camila", "Luna", "Sofia", "Avery", "Mila", "Aria", "Scarlett", "Penelope", "Layla", "Chloe", "Victoria", "Madison" };
            
            var cities = new[] { "Kuala Lumpur", "George Town", "Johor Bahru", "Ipoh", "Kuching", "Kota Kinabalu", "Shah Alam", "Melaka", "Alor Setar", "Miri", "Petaling Jaya", "Kuantan", "Singapore", "Bangkok", "Jakarta", "Ho Chi Minh City", "Manila", "Seoul", "Tokyo", "Taipei" };
            var countries = new[] { "Malaysia", "Malaysia", "Malaysia", "Malaysia", "Malaysia", "Malaysia", "Malaysia", "Malaysia", "Malaysia", "Malaysia", "Malaysia", "Malaysia", "Singapore", "Thailand", "Indonesia", "Vietnam", "Philippines", "South Korea", "Japan", "Taiwan" };

            var jobs = new[] { "Software Engineer", "Data Analyst", "Product Manager", "Graphic Designer", "Marketing Specialist", "Teacher", "Nurse", "Accountant", "Chef", "Photographer", "Architect", "Writer", "Sales Manager", "Consultant", "Student", "Barista", "Fitness Trainer", "Doctor", "Lawyer", "Entrepreneur" };
            var companies = new[] { "TechSol", "Global Corp", "Creative Studio", "EduFirst", "HealthPlus", "FinancePro", "Foodies", "PixelArt", "BuildIt", "Freelance", "StartupInc", "CafeOne", "FitLife", "City Hospital", "Legal Partners", "Self-Employed", "University of Malaya", "Sunway Group", "Grab", "Shopee" };
            var schools = new[] { "University of Malaya", "Universiti Putra Malaysia", "Universiti Kebangsaan Malaysia", "Universiti Sains Malaysia", "Universiti Teknologi Malaysia", "Monash University", "Taylor's University", "Sunway University", "UCSI University", "Help University" };
            
            // Standardized Options matching client/_constants/profile-options.ts
            var relationshipGoals = new[] { "Long-term partner", "Short-term fun", "New friends" };
            var educationLevels = new[] { "High School", "Some College", "Associate Degree", "Bachelor's Degree", "Master's Degree", "PhD", "Professional Degree", "Trade School" };
            var familyPlans = new[] { "Want kids", "Don't want kids", "Have kids", "Not sure", "Want more kids" };
            var personalityTypes = new[] { "INTJ", "INTP", "ENTJ", "ENTP", "INFJ", "INFP", "ENFJ", "ENFP", "ISTJ", "ISFJ", "ESTJ", "ESFJ", "ISTP", "ISFP", "ESTP", "ESFP" };
            var communicationStyles = new[] { "Direct", "Thoughtful", "Playful", "Serious", "Casual", "Formal" };
            var loveStyles = new[] { "Physical touch", "Quality time", "Words of affirmation", "Acts of service", "Gifts" };
            var petsOptions = new[] { "Has dogs", "Has cats", "Has other pets", "No pets", "Loves pets", "Allergic to pets" };
            var drinkingOptions = new[] { "Never", "Socially", "Regularly", "Prefer not to say" };
            var smokingOptions = new[] { "Never", "Socially", "Regularly", "Prefer not to say" };
            var workoutOptions = new[] { "Never", "Sometimes", "Regularly", "Daily" };
            var dietaryPreferences = new[] { "Omnivore", "Vegetarian", "Vegan", "Pescatarian", "Keto", "Paleo", "Halal", "Kosher", "Gluten-free", "No preference" };
            var sleepingHabits = new[] { "Early bird", "Night owl", "Flexible" };
            var zodiacSigns = new[] { "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces" };
            var languagesList = new[] { "English", "Malay", "Mandarin", "Spanish", "French", "German", "Japanese", "Korean", "Arabic", "Hindi" };

            var passionsList = new[] { 
                "Coffee", "Brunch", "Parties", "Sailing", "Surfing", "Tattoos", "Skiing", "Snowboarding", "Festivals", "Shopping", 
                "Walking My Dog", "Food tours", "Board Games", "Trivia", "Craft Beer", "Wine", "Volunteering", "Environmentalism", "Cooking", 
                "Astrology", "Gardening", "Art", "Soccer", "Dancing", "Museums", "Photography", "Travel", "Reading", "Music", "Movies", 
                "Gaming", "Fitness", "Yoga", "Meditation", "Hiking", "Camping", "Cycling", "Running", "Swimming", "Basketball" 
            };
            
            var promptsList = new[] 
            { 
                new { id = 1, text = "I'm a great +1 because...", answer = "I bring the best snacks and good vibes." },
                new { id = 2, text = "The way to my heart is...", answer = "Through food and honest conversation." },
                new { id = 3, text = "I'm looking for...", answer = "Someone who loves adventure and trying new things." },
                new { id = 4, text = "My simple pleasures...", answer = "A good cup of coffee on a rainy morning." },
                new { id = 5, text = "The most spontaneous thing I've done...", answer = "Booked a flight to Bali an hour before departure." },
                new { id = 6, text = "My most irrational fear...", answer = "Spiders, definitely spiders." }
            };

            var artists = new[] { 
                new { Name = "Taylor Swift", Id = "06HL4z0CvFAsei5ujU9wyJ", Image = "https://i.scdn.co/image/ab6761610000e5eb5a836a0be9f934f3738c581d" },
                new { Name = "Ed Sheeran", Id = "6eUKZXaKkcviH0Ku9w2n3V", Image = "https://i.scdn.co/image/ab6761610000e5eb12a2ef08d00dd7451a6dbed6" },
                new { Name = "The Weeknd", Id = "1Xyo4u8uXC1ZmMpatF05PJ", Image = "https://i.scdn.co/image/ab6761610000e5eb214f3cf1cbe7139c1f265b4e" },
                new { Name = "Drake", Id = "3TVXtAsR1Inumwj472S9r4", Image = "https://i.scdn.co/image/ab6761610000e5eb4293385d324db8558179afd9" },
                new { Name = "Justin Bieber", Id = "1uNFoZAHBGtllmzznpCI3s", Image = "https://i.scdn.co/image/ab6761610000e5eb8ae7f2aaa9817a704a8bddd9" },
                new { Name = "Ariana Grande", Id = "66CXWjxzNUsdJxJ2JdwvnR", Image = "https://i.scdn.co/image/ab6761610000e5eb5a00969a4698c3132a15fbb0" },
                new { Name = "BTS", Id = "3Nrfpe0tUJi4K4DXYWgMUX", Image = "https://i.scdn.co/image/ab6761610000e5eb82a5d58059f81867b871d8b6" },
                new { Name = "Coldplay", Id = "4gzpq5DPGxESwhyoD1fSzh", Image = "https://i.scdn.co/image/ab6761610000e5eb989ed05e1f0570cc4726c2d3" },
                new { Name = "Post Malone", Id = "246dkjvS1zLTtiykXe5h60", Image = "https://i.scdn.co/image/ab6761610000e5eb6be070445b03e0b63147c2c1" },
                new { Name = "Imagine Dragons", Id = "53XhwfbYqKCa1cC15pYq2q", Image = "https://i.scdn.co/image/ab6761610000e5eb920dc1f617550de8388f368e" }
            };
            var anthems = new[] { "Cruel Summer", "Shape of You", "Blinding Lights", "One Dance", "Stay", "7 Rings", "Butter", "Yellow", "Sunflower", "Believer" };

            // 4. Generate Users (25 Male, 25 Female)
            var users = new List<AppUser>();

            for (int i = 0; i < 50; i++)
            {
                var isMale = i < 25;
                var gender = isMale ? "male" : "female";
                var name = isMale ? maleNames[i] : femaleNames[i - 25];
                var username = name.ToLower() + (random.Next(10, 99));

                var cityIndex = random.Next(cities.Length);
                
                var user = new AppUser
                {
                    UserName = username,
                    Email = "", // Leave empty as requested
                    KnownAs = name,
                    Gender = gender,
                    DateOfBirth = DateOnly.FromDateTime(DateTime.Today.AddYears(-random.Next(20, 35))),
                    City = cities[cityIndex],
                    Country = countries[cityIndex],
                    Created = DateTime.UtcNow.AddDays(-random.Next(1, 100)),
                    LastActive = DateTime.UtcNow,
                    
                    // Profile Details - Fully Populated
                    Introduction = $"Hi, I'm {name}! I love exploring new places and meeting new people.",
                    // LookingFor = isMale ? "female" : "male", // Removed
                    Interests = "Travel, Food, Movies",
                    RelationshipGoal = relationshipGoals[random.Next(relationshipGoals.Length)],
                    Height = random.Next(150, 190),
                    LanguagesJson = JsonSerializer.Serialize(languagesList.OrderBy(x => random.Next()).Take(2).ToList()),
                    Zodiac = zodiacSigns[random.Next(zodiacSigns.Length)],
                    Education = educationLevels[random.Next(educationLevels.Length)],
                    FamilyPlans = familyPlans[random.Next(familyPlans.Length)],
                    PersonalityType = personalityTypes[random.Next(personalityTypes.Length)],
                    CommunicationStyle = communicationStyles[random.Next(communicationStyles.Length)],
                    LoveStyle = loveStyles[random.Next(loveStyles.Length)],
                    Pets = petsOptions[random.Next(petsOptions.Length)],
                    Drinking = drinkingOptions[random.Next(drinkingOptions.Length)],
                    Smoking = smokingOptions[random.Next(smokingOptions.Length)],
                    Workout = workoutOptions[random.Next(workoutOptions.Length)],
                    DietaryPreference = dietaryPreferences[random.Next(dietaryPreferences.Length)],
                    SleepingHabits = sleepingHabits[random.Next(sleepingHabits.Length)],
                    
                    JobTitle = jobs[random.Next(jobs.Length)],
                    Company = companies[random.Next(companies.Length)],
                    School = schools[random.Next(schools.Length)],
                    
                    PassionsJson = JsonSerializer.Serialize(passionsList.OrderBy(x => random.Next()).Take(5).ToList()),
                    PromptsJson = JsonSerializer.Serialize(new[] { promptsList[random.Next(promptsList.Length)] }),
                    
                    SpotifyAnthem = anthems[random.Next(anthems.Length)],
                    SpotifyArtistsJson = JsonSerializer.Serialize(artists.OrderBy(x => random.Next()).Take(3).Select(a => new { id = a.Id, name = a.Name, imageUrl = a.Image }).ToList()),

                    IsVerified = random.Next(0, 3) == 0, // 33% chance verified
                    Status = UserStatus.Active
                };

                // Add Photos (5-6 per user)
                var photoCount = random.Next(5, 7); // Generates 5 or 6
                for (int p = 0; p < photoCount; p++)
                {
                    // To ensure distinct photos for each user
                    var seed = (i * 6) + p + 1; 
                    if (seed > 99) seed = seed % 99 + 1;

                    user.Photos.Add(new Photo
                    {
                        Url = $"https://randomuser.me/api/portraits/{(isMale ? "men" : "women")}/{seed}.jpg",
                        IsMain = p == 0,
                        IsApproved = true
                    });
                }
                
                users.Add(user);
            }

            // Save Users to get IDs
            foreach(var user in users)
            {
                await userManager.CreateAsync(user, "Pa$$w0rd");
                await userManager.AddToRoleAsync(user, "Member");
            }

            // 5. Create Admin
            var admin = new AppUser
            {
                UserName = "admin",
                KnownAs = "Admin",
                Gender = "male",
                DateOfBirth = new DateOnly(1990, 1, 1),
                City = "Kuala Lumpur",
                Country = "Malaysia",
                Created = DateTime.UtcNow,
                LastActive = DateTime.UtcNow
            };
            await userManager.CreateAsync(admin, "Julaw888");
            await userManager.AddToRoleAsync(admin, "Admin");


            // 6. Generate Interactions (Likes and Messages)
            // Need to reload users to ensure we have their IDs from DB? 
            // CreateAsync should populate the ID in the entity instance, but let's be safe.
            // Actually Entity Framework populates the ID on saving.
            
            // Likes
            var likes = new List<UserLike>();
            for (int k = 0; k < 150; k++)
            {
                var source = users[random.Next(users.Count)];
                var target = users[random.Next(users.Count)];
                
                if (source.Id != target.Id && !likes.Any(l => l.SourceUserId == source.Id && l.TargetUserId == target.Id))
                {
                    likes.Add(new UserLike { SourceUserId = source.Id, TargetUserId = target.Id });
                }
            }
            context.Likes.AddRange(likes);
            await context.SaveChangesAsync();

            // Messages (Create some matches and conversations)
            // A match happens when both like each other. Let's force some matches.
            for (int k = 0; k < 10; k++)
            {
               var user1 = users[k]; // male
               var user2 = users[k + 25]; // female
               
               // Mutual like
               if (!context.Likes.Any(l => l.SourceUserId == user1.Id && l.TargetUserId == user2.Id))
                   context.Likes.Add(new UserLike { SourceUserId = user1.Id, TargetUserId = user2.Id });
               
               if (!context.Likes.Any(l => l.SourceUserId == user2.Id && l.TargetUserId == user1.Id))
                   context.Likes.Add(new UserLike { SourceUserId = user2.Id, TargetUserId = user1.Id });

               // Conversation
               context.Messages.Add(new Message 
               { 
                   SenderId = user1.Id, SenderUsername = user1.UserName, 
                   RecipientId = user2.Id, RecipientUsername = user2.UserName,
                   Content = "Hi there! Nice profile.",
                   DateRead = DateTime.UtcNow, 
                   MessageSent = DateTime.UtcNow.AddMinutes(-10)
               });
               
               context.Messages.Add(new Message 
               { 
                   SenderId = user2.Id, SenderUsername = user2.UserName, 
                   RecipientId = user1.Id, RecipientUsername = user1.UserName,
                   Content = "Hey! Thanks, yours too. How are you?",
                   MessageSent = DateTime.UtcNow
               });
            }

            await context.SaveChangesAsync();
        }
    }
}