using Microsoft.ML.Data;

namespace API.ML
{
    /// <summary>
    /// Feature vector class for K-Means clustering
    /// Contains normalized user attributes for machine learning
    /// </summary>
    public class UserFeatureVector
    {
        [LoadColumn(0)]
        public int UserId { get; set; }

        // Numerical features (normalized 0-1)
        [LoadColumn(1)]
        public float AgeNormalized { get; set; }

        [LoadColumn(2)]
        public float HeightNormalized { get; set; }

        [LoadColumn(3)]
        public float ProfileCompletion { get; set; }

        [LoadColumn(4)]
        public float AccountAgeNormalized { get; set; }

        [LoadColumn(5)]
        public float ActivityScore { get; set; }

        // Relationship Goal (one-hot encoded: 3 features)
        [LoadColumn(6)]
        public float RelationshipGoal_LongTerm { get; set; }

        [LoadColumn(7)]
        public float RelationshipGoal_ShortTerm { get; set; }

        [LoadColumn(8)]
        public float RelationshipGoal_Friends { get; set; }

        // Personality Type (encoded as single feature, normalized)
        [LoadColumn(9)]
        public float PersonalityTypeEncoded { get; set; }

        // Communication Style (encoded)
        [LoadColumn(10)]
        public float CommunicationStyleEncoded { get; set; }

        // Love Style (encoded)
        [LoadColumn(11)]
        public float LoveStyleEncoded { get; set; }

        // Education (encoded)
        [LoadColumn(12)]
        public float EducationEncoded { get; set; }

        // Family Plans (encoded)
        [LoadColumn(13)]
        public float FamilyPlansEncoded { get; set; }

        // Lifestyle features (binary/encoded)
        [LoadColumn(14)]
        public float PetsEncoded { get; set; }

        [LoadColumn(15)]
        public float DrinkingEncoded { get; set; }

        [LoadColumn(16)]
        public float SmokingEncoded { get; set; }

        [LoadColumn(17)]
        public float WorkoutEncoded { get; set; }

        [LoadColumn(18)]
        public float DietaryPreferenceEncoded { get; set; }

        [LoadColumn(19)]
        public float SleepingHabitsEncoded { get; set; }

        // Interests/Passions count (normalized)
        [LoadColumn(20)]
        public float InterestsCountNormalized { get; set; }

        [LoadColumn(21)]
        public float PassionsCountNormalized { get; set; }

        // Zodiac (encoded)
        [LoadColumn(22)]
        public float ZodiacEncoded { get; set; }

        /// <summary>
        /// Get all features as an array for similarity calculations
        /// </summary>
        public float[] GetFeaturesArray()
        {
            return new float[]
            {
                AgeNormalized,
                HeightNormalized,
                ProfileCompletion,
                AccountAgeNormalized,
                ActivityScore,
                RelationshipGoal_LongTerm,
                RelationshipGoal_ShortTerm,
                RelationshipGoal_Friends,
                PersonalityTypeEncoded,
                CommunicationStyleEncoded,
                LoveStyleEncoded,
                EducationEncoded,
                FamilyPlansEncoded,
                PetsEncoded,
                DrinkingEncoded,
                SmokingEncoded,
                WorkoutEncoded,
                DietaryPreferenceEncoded,
                SleepingHabitsEncoded,
                InterestsCountNormalized,
                PassionsCountNormalized,
                ZodiacEncoded
            };
        }
    }

    /// <summary>
    /// Prediction result from K-Means clustering
    /// </summary>
    public class ClusterPrediction
    {
        [ColumnName("PredictedLabel")]
        public uint PredictedClusterId { get; set; }

        [ColumnName("Score")]
        public float[] Distances { get; set; }
    }
}

