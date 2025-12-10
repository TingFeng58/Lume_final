using API.Entities;
using System.Text.Json;

namespace API.ML
{
    /// <summary>
    /// Extracts and converts user profile data into feature vectors for machine learning
    /// </summary>
    public static class FeatureExtractor
    {
        // Normalization ranges
        private const float MIN_AGE = 18f;
        private const float MAX_AGE = 100f;
        private const float MIN_HEIGHT = 140f; // cm
        private const float MAX_HEIGHT = 200f; // cm
        private const int MAX_ACCOUNT_AGE_DAYS = 3650; // ~10 years

        /// <summary>
        /// Converts an AppUser entity to a UserFeatureVector for ML processing
        /// </summary>
        public static UserFeatureVector ExtractFeatures(AppUser user)
        {
            if (user == null)
                throw new ArgumentNullException(nameof(user));

            var now = DateTime.UtcNow;
            var age = CalculateAge(user.DateOfBirth);
            var accountAgeDays = (now - user.Created).TotalDays;

            return new UserFeatureVector
            {
                UserId = user.Id,
                AgeNormalized = NormalizeAge(age),
                HeightNormalized = NormalizeHeight(user.Height),
                ProfileCompletion = CalculateProfileCompletion(user),
                AccountAgeNormalized = NormalizeAccountAge(accountAgeDays),
                ActivityScore = CalculateActivityScore(user.LastActive, now),
                RelationshipGoal_LongTerm = EncodeRelationshipGoal(user.RelationshipGoal, "Long-term partner"),
                RelationshipGoal_ShortTerm = EncodeRelationshipGoal(user.RelationshipGoal, "Short-term fun"),
                RelationshipGoal_Friends = EncodeRelationshipGoal(user.RelationshipGoal, "New friends"),
                PersonalityTypeEncoded = EncodeCategorical(user.PersonalityType),
                CommunicationStyleEncoded = EncodeCategorical(user.CommunicationStyle),
                LoveStyleEncoded = EncodeCategorical(user.LoveStyle),
                EducationEncoded = EncodeCategorical(user.Education),
                FamilyPlansEncoded = EncodeCategorical(user.FamilyPlans),
                PetsEncoded = EncodeCategorical(user.Pets),
                DrinkingEncoded = EncodeCategorical(user.Drinking),
                SmokingEncoded = EncodeCategorical(user.Smoking),
                WorkoutEncoded = EncodeCategorical(user.Workout),
                DietaryPreferenceEncoded = EncodeCategorical(user.DietaryPreference),
                SleepingHabitsEncoded = EncodeCategorical(user.SleepingHabits),
                InterestsCountNormalized = NormalizeInterestsCount(user.Interests),
                PassionsCountNormalized = NormalizePassionsCount(user.PassionsJson),
                ZodiacEncoded = EncodeCategorical(user.Zodiac)
            };
        }

        private static int CalculateAge(DateOnly dateOfBirth)
        {
            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            var age = today.Year - dateOfBirth.Year;
            if (dateOfBirth > today.AddYears(-age)) age--;
            var clampedAge = Math.Max(MIN_AGE, Math.Min(MAX_AGE, (float)age));
            return (int)clampedAge;
        }

        private static float NormalizeAge(int age)
        {
            return (age - MIN_AGE) / (MAX_AGE - MIN_AGE);
        }

        private static float NormalizeHeight(int? height)
        {
            if (!height.HasValue || height.Value <= 0)
                return 0.5f; // Default middle value for missing height

            var h = Math.Max(MIN_HEIGHT, Math.Min(MAX_HEIGHT, height.Value));
            return (h - MIN_HEIGHT) / (MAX_HEIGHT - MIN_HEIGHT);
        }

        private static float NormalizeAccountAge(double days)
        {
            return (float)Math.Min(1.0, days / MAX_ACCOUNT_AGE_DAYS);
        }

        private static float CalculateActivityScore(DateTime lastActive, DateTime now)
        {
            var daysSinceActive = (now - lastActive).TotalDays;
            
            // Score decreases as days since last active increases
            // Active within 1 day = 1.0, within 7 days = 0.7, within 30 days = 0.3, >30 days = 0.1
            if (daysSinceActive <= 1) return 1.0f;
            if (daysSinceActive <= 7) return 0.7f;
            if (daysSinceActive <= 30) return 0.3f;
            return 0.1f;
        }

        private static float CalculateProfileCompletion(AppUser user)
        {
            int completed = 0;
            int total = 0;

            // Basic fields
            total += 3;
            if (!string.IsNullOrWhiteSpace(user.Introduction)) completed++;
            if (!string.IsNullOrWhiteSpace(user.LookingFor)) completed++;
            if (!string.IsNullOrWhiteSpace(user.City)) completed++;

            // Extended fields
            var fields = new object[] { user.Height, user.RelationshipGoal, user.Zodiac, user.Education,
                user.FamilyPlans, user.PersonalityType, user.CommunicationStyle, user.LoveStyle,
                user.Pets, user.Drinking, user.Smoking, user.Workout, user.DietaryPreference,
                user.SleepingHabits, user.JobTitle, user.Company, user.School };

            foreach (var field in fields)
            {
                total += 3;
                if (!string.IsNullOrWhiteSpace(field?.ToString())) completed += 3;
            }

            // Arrays
            total += 3;
            if (!string.IsNullOrWhiteSpace(user.LanguagesJson)) completed += 3;

            total += 15;
            var passionsCount = ParseJsonArray(user.PassionsJson)?.Count ?? 0;
            if (passionsCount >= 3) completed += 15;

            total += 3;
            if (!string.IsNullOrWhiteSpace(user.Interests)) completed += 3;

            // Photos
            total += 10;
            if (user.Photos != null && user.Photos.Count > 0) completed += 10;

            return total > 0 ? (float)completed / total : 0f;
        }

        private static float EncodeRelationshipGoal(string goal, string targetGoal)
        {
            return string.Equals(goal, targetGoal, StringComparison.OrdinalIgnoreCase) ? 1.0f : 0.0f;
        }

        private static float EncodeCategorical(string value)
        {
            if (string.IsNullOrWhiteSpace(value))
                return 0.0f;

            // Simple hash-based encoding (normalized to 0-1)
            var hash = value.GetHashCode();
            return (float)((hash % 1000 + 1000) % 1000) / 1000f;
        }

        private static float NormalizeInterestsCount(string interests)
        {
            if (string.IsNullOrWhiteSpace(interests))
                return 0f;

            // Count comma-separated interests
            var count = interests.Split(',', StringSplitOptions.RemoveEmptyEntries).Length;
            return Math.Min(1.0f, count / 10f); // Normalize assuming max 10 interests
        }

        private static float NormalizePassionsCount(string passionsJson)
        {
            var passions = ParseJsonArray(passionsJson);
            var count = passions?.Count ?? 0;
            return Math.Min(1.0f, count / 10f); // Normalize assuming max 10 passions
        }

        private static List<string> ParseJsonArray(string json)
        {
            if (string.IsNullOrWhiteSpace(json))
                return new List<string>();

            try
            {
                return JsonSerializer.Deserialize<List<string>>(json) ?? new List<string>();
            }
            catch
            {
                return new List<string>();
            }
        }
    }
}

