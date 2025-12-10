using API.Data;
using API.Entities;
using API.Interfaces;
using API.ML;
using Microsoft.EntityFrameworkCore;
using Microsoft.ML;
using Microsoft.ML.Data;
using System.Collections.Concurrent;

namespace API.Services
{
    /// <summary>
    /// Machine learning service for matchmaking using K-Means clustering
    /// </summary>
    public class MatchmakingService : IMatchmakingService
    {
        private readonly DataContext _context;
        private readonly ILogger<MatchmakingService> _logger;
        private MLContext _mlContext;
        private ITransformer _model;
        private PredictionEngine<UserFeatureVector, ClusterPrediction> _predictionEngine;
        private ConcurrentDictionary<int, int> _clusterCache; // userId -> clusterId
        private ConcurrentDictionary<string, double> _compatibilityCache; // "userId1_userId2" -> score
        private readonly string _modelPath;
        private bool _isModelReady = false;
        private DateTime? _lastTrained;
        private int _clusterCount = 0;

        public bool IsModelReady => _isModelReady;

        public MatchmakingService(DataContext context, ILogger<MatchmakingService> logger)
        {
            _context = context;
            _logger = logger;
            _mlContext = new MLContext(seed: 0);
            _clusterCache = new ConcurrentDictionary<int, int>();
            _compatibilityCache = new ConcurrentDictionary<string, double>();
            
            // Model path: API/Models/matchmaking-model.zip
            var basePath = Path.Combine(Directory.GetCurrentDirectory(), "Models");
            Directory.CreateDirectory(basePath);
            _modelPath = Path.Combine(basePath, "matchmaking-model.zip");
        }

        public async Task<bool> TrainModelAsync()
        {
            try
            {
                _logger.LogInformation("Starting K-Means model training...");

                // Get all active users with discovery enabled
                var users = await _context.Users
                    .Where(u => u.EnableDiscovery && u.Status == UserStatus.Active)
                    .ToListAsync();

                if (users.Count < 10)
                {
                    _logger.LogWarning("Not enough users for training. Need at least 10 users.");
                    return false;
                }

                // Extract features
                var featureVectors = users.Select(u => FeatureExtractor.ExtractFeatures(u)).ToList();

                // Create IDataView
                var dataView = _mlContext.Data.LoadFromEnumerable(featureVectors);

                // Determine optimal number of clusters (use square root of user count, min 3, max 10)
                var optimalClusters = Math.Max(3, Math.Min(10, (int)Math.Sqrt(users.Count)));

                // Define pipeline
                var pipeline = _mlContext.Transforms.Concatenate("Features", 
                    nameof(UserFeatureVector.AgeNormalized),
                    nameof(UserFeatureVector.HeightNormalized),
                    nameof(UserFeatureVector.ProfileCompletion),
                    nameof(UserFeatureVector.AccountAgeNormalized),
                    nameof(UserFeatureVector.ActivityScore),
                    nameof(UserFeatureVector.RelationshipGoal_LongTerm),
                    nameof(UserFeatureVector.RelationshipGoal_ShortTerm),
                    nameof(UserFeatureVector.RelationshipGoal_Friends),
                    nameof(UserFeatureVector.PersonalityTypeEncoded),
                    nameof(UserFeatureVector.CommunicationStyleEncoded),
                    nameof(UserFeatureVector.LoveStyleEncoded),
                    nameof(UserFeatureVector.EducationEncoded),
                    nameof(UserFeatureVector.FamilyPlansEncoded),
                    nameof(UserFeatureVector.PetsEncoded),
                    nameof(UserFeatureVector.DrinkingEncoded),
                    nameof(UserFeatureVector.SmokingEncoded),
                    nameof(UserFeatureVector.WorkoutEncoded),
                    nameof(UserFeatureVector.DietaryPreferenceEncoded),
                    nameof(UserFeatureVector.SleepingHabitsEncoded),
                    nameof(UserFeatureVector.InterestsCountNormalized),
                    nameof(UserFeatureVector.PassionsCountNormalized),
                    nameof(UserFeatureVector.ZodiacEncoded))
                    .Append(_mlContext.Clustering.Trainers.KMeans(
                        numberOfClusters: optimalClusters));

                // Train model
                _model = pipeline.Fit(dataView);

                // Create prediction engine
                _predictionEngine = _mlContext.Model.CreatePredictionEngine<UserFeatureVector, ClusterPrediction>(_model);

                // Clear caches
                _clusterCache.Clear();
                _compatibilityCache.Clear();

                // Cache cluster assignments
                foreach (var user in users)
                {
                    var features = FeatureExtractor.ExtractFeatures(user);
                    var prediction = _predictionEngine.Predict(features);
                    _clusterCache[user.Id] = (int)prediction.PredictedClusterId;
                }

                _isModelReady = true;
                _lastTrained = DateTime.UtcNow;
                _clusterCount = optimalClusters;

                _logger.LogInformation($"Model training completed. Clusters: {optimalClusters}, Users: {users.Count}");

                // Save model
                await SaveModelAsync(_modelPath);

                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error training K-Means model");
                return false;
            }
        }

        public async Task<int?> PredictClusterAsync(int userId)
        {
            if (!_isModelReady)
                return null;

            // Check cache first
            if (_clusterCache.TryGetValue(userId, out var cachedCluster))
                return cachedCluster;

            try
            {
                var user = await _context.Users.FindAsync(userId);
                if (user == null || !user.EnableDiscovery || user.Status != UserStatus.Active)
                    return null;

                var features = FeatureExtractor.ExtractFeatures(user);
                var prediction = _predictionEngine.Predict(features);
                var clusterId = (int)prediction.PredictedClusterId;

                _clusterCache[userId] = clusterId;
                return clusterId;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error predicting cluster for user {userId}");
                return null;
            }
        }

        public async Task<List<int>> GetCompatibleUserIdsAsync(int userId, int count = 50)
        {
            if (!_isModelReady)
                return new List<int>();

            var userCluster = await PredictClusterAsync(userId);
            if (!userCluster.HasValue)
                return new List<int>();

            try
            {
                // Get users in the same cluster
                var users = await _context.Users
                    .Where(u => u.EnableDiscovery && u.Status == UserStatus.Active && u.Id != userId)
                    .ToListAsync();

                var compatibleUsers = new List<(int UserId, double Score)>();

                foreach (var user in users)
                {
                    var score = await CalculateCompatibilityScoreAsync(userId, user.Id);
                    compatibleUsers.Add((user.Id, score));
                }

                return compatibleUsers
                    .OrderByDescending(x => x.Score)
                    .Take(count)
                    .Select(x => x.UserId)
                    .ToList();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error getting compatible users for user {userId}");
                return new List<int>();
            }
        }

        public async Task<double> CalculateCompatibilityScoreAsync(int userId1, int userId2)
        {
            if (!_isModelReady)
                return 0.5; // Default neutral score

            // Check cache
            var cacheKey1 = $"{userId1}_{userId2}";
            var cacheKey2 = $"{userId2}_{userId1}";
            
            if (_compatibilityCache.TryGetValue(cacheKey1, out var cachedScore))
                return cachedScore;
            if (_compatibilityCache.TryGetValue(cacheKey2, out cachedScore))
                return cachedScore;

            try
            {
                var user1 = await _context.Users.FindAsync(userId1);
                var user2 = await _context.Users.FindAsync(userId2);

                if (user1 == null || user2 == null)
                    return 0.0;

                var cluster1 = await PredictClusterAsync(userId1);
                var cluster2 = await PredictClusterAsync(userId2);

                if (!cluster1.HasValue || !cluster2.HasValue)
                    return 0.5;

                // Base score: same cluster = higher compatibility
                double score = cluster1.Value == cluster2.Value ? 0.8 : 0.3;

                // Feature similarity bonus
                var features1 = FeatureExtractor.ExtractFeatures(user1);
                var features2 = FeatureExtractor.ExtractFeatures(user2);

                var similarity = CalculateFeatureSimilarity(features1, features2);
                score = (score * 0.6) + (similarity * 0.4); // Weighted combination

                // Ensure score is between 0 and 1
                score = Math.Max(0.0, Math.Min(1.0, score));

                // Cache result
                _compatibilityCache[cacheKey1] = score;
                return score;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error calculating compatibility between {userId1} and {userId2}");
                return 0.5;
            }
        }

        private double CalculateFeatureSimilarity(UserFeatureVector features1, UserFeatureVector features2)
        {
            var f1 = features1.GetFeaturesArray();
            var f2 = features2.GetFeaturesArray();

            if (f1.Length != f2.Length)
                return 0.0;

            // Calculate cosine similarity
            double dotProduct = 0;
            double norm1 = 0;
            double norm2 = 0;

            for (int i = 0; i < f1.Length; i++)
            {
                dotProduct += f1[i] * f2[i];
                norm1 += f1[i] * f1[i];
                norm2 += f2[i] * f2[i];
            }

            if (norm1 == 0 || norm2 == 0)
                return 0.0;

            return dotProduct / (Math.Sqrt(norm1) * Math.Sqrt(norm2));
        }

        public async Task<bool> SaveModelAsync(string path)
        {
            try
            {
                if (_model == null)
                    return false;

                _mlContext.Model.Save(_model, null, path);
                _logger.LogInformation($"Model saved to {path}");
                return await Task.FromResult(true);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error saving model to {path}");
                return false;
            }
        }

        public async Task<bool> LoadModelAsync(string path)
        {
            try
            {
                if (!File.Exists(path))
                {
                    _logger.LogWarning($"Model file not found: {path}");
                    return false;
                }

                _model = _mlContext.Model.Load(path, out var modelInputSchema);
                _predictionEngine = _mlContext.Model.CreatePredictionEngine<UserFeatureVector, ClusterPrediction>(_model);

                // Determine cluster count from model (approximate)
                _clusterCount = 5; // Default, could be extracted from model metadata

                _isModelReady = true;
                _logger.LogInformation($"Model loaded from {path}");
                return await Task.FromResult(true);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error loading model from {path}");
                return false;
            }
        }

        public async Task<ModelStatus> GetModelStatusAsync()
        {
            var userCount = await _context.Users
                .Where(u => u.EnableDiscovery && u.Status == UserStatus.Active)
                .CountAsync();

            return new ModelStatus
            {
                IsTrained = _isModelReady,
                ClusterCount = _clusterCount,
                LastTrained = _lastTrained,
                UserCount = userCount,
                ModelPath = _modelPath
            };
        }
    }
}

