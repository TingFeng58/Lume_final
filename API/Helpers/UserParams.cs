namespace API.Helpers
{
    public class UserParams : PaginationParams
    {
        public string CurrentUsername { get; set; }
        public string Gender { get; set; }
        public int MinAge { get; set; } = 18;
        public int MaxAge { get; set; } = 100;
        public string OrderBy { get; set; } = "lastActive";
        public string Goal { get; set; } // Relationship goal filter: "long-term", "short-term", "friends"
        public string DiscoveryPreference { get; set; } // "balanced" or "recent"
        public List<string> Interests { get; set; } = new List<string>(); // Shared interests or hobbies filter
    }
}
