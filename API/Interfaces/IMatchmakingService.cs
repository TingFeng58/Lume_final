namespace API.Interfaces
{
    /// <summary>
    /// Service interface for machine learning-based matchmaking using K-Means clustering
    /// </summary>
    public interface IMatchmakingService
    {
        /// <summary>
        /// Trains the K-Means model on all users in the database
        /// </summary>
        Task<bool> TrainModelAsync();

        /// <summary>
        /// Gets the cluster assignment for a specific user
        /// </summary>
        Task<int?> PredictClusterAsync(int userId);

        /// <summary>
        /// Gets compatible user IDs based on cluster similarity
        /// </summary>
        Task<List<int>> GetCompatibleUserIdsAsync(int userId, int count = 50);

        /// <summary>
        /// Calculates compatibility score between two users (0.0 to 1.0)
        /// </summary>
        Task<double> CalculateCompatibilityScoreAsync(int userId1, int userId2);

        /// <summary>
        /// Saves the trained model to disk
        /// </summary>
        Task<bool> SaveModelAsync(string path);

        /// <summary>
        /// Loads a trained model from disk
        /// </summary>
        Task<bool> LoadModelAsync(string path);

        /// <summary>
        /// Checks if the model is trained and ready to use
        /// </summary>
        bool IsModelReady { get; }

        /// <summary>
        /// Gets model status information
        /// </summary>
        Task<ModelStatus> GetModelStatusAsync();
    }

    public class ModelStatus
    {
        public bool IsTrained { get; set; }
        public int ClusterCount { get; set; }
        public DateTime? LastTrained { get; set; }
        public int UserCount { get; set; }
        public string ModelPath { get; set; }
    }
}

