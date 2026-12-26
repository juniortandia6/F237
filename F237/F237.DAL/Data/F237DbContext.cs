using F237.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace F237.DAL.Data
{
    public class F237DbContext : DbContext
    {
        public F237DbContext(DbContextOptions<F237DbContext> options) : base(options)
        {
        }

        // Tables
        public DbSet<Equipe> Equipes { get; set; }
        public DbSet<Joueur> Joueurs { get; set; }
        public DbSet<Match> Matchs { get; set; }
        public DbSet<Saison> Saisons { get; set; }
        public DbSet<Classement> Classements { get; set; }
        public DbSet<ButMatch> ButsMatch { get; set; }
        public DbSet<EvenementMatch> EvenementsMatch { get; set; }
        public DbSet<Pari> Paris { get; set; }
        public DbSet<PariGroupe> PariGroupes { get; set; }
        public DbSet<Utilisateur> Utilisateurs { get; set; }
        public DbSet<Transaction> Transactions { get; set; }
        public DbSet<DemandeRetrait> DemandesRetrait { get; set; }
        public DbSet<Transfert> Transferts { get; set; }
        public DbSet<Article> Articles { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // Equipe - Match (double relation)
            modelBuilder.Entity<Match>()
                .HasOne(m => m.EquipeDomicile)
                .WithMany(e => e.MatchsDomicile)
                .HasForeignKey(m => m.EquipeDomicileId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Match>()
                .HasOne(m => m.EquipeExterieur)
                .WithMany(e => e.MatchsExterieur)
                .HasForeignKey(m => m.EquipeExterieurId)
                .OnDelete(DeleteBehavior.Restrict);

            // Cotes : 2 décimales (ex. 2.15)
            modelBuilder.Entity<Match>(e =>
            {
                e.Property(m => m.CoteDomicile).HasPrecision(6, 2);
                e.Property(m => m.CoteNul).HasPrecision(6, 2);
                e.Property(m => m.CoteExterieur).HasPrecision(6, 2);
            });

            // Cote d'un pari, figée au moment du pari : 2 décimales aussi
            modelBuilder.Entity<Pari>().Property(p => p.Cote).HasPrecision(6, 2);

            // Transfert - Equipe (double relation)
            modelBuilder.Entity<Transfert>()
                .HasOne(t => t.EquipeDepart)
                .WithMany()
                .HasForeignKey(t => t.EquipeDepartId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Transfert>()
                .HasOne(t => t.EquipeArrivee)
                .WithMany()
                .HasForeignKey(t => t.EquipeArriveeId)
                .OnDelete(DeleteBehavior.Restrict);

            // Événements de match (penalty manqué, cartons) : supprimés avec le match ;
            // si le joueur est supprimé, l'événement reste (sans lien)
            modelBuilder.Entity<EvenementMatch>(e =>
            {
                e.HasOne(ev => ev.Match).WithMany(m => m.Evenements)
                    .HasForeignKey(ev => ev.MatchId).OnDelete(DeleteBehavior.Cascade);
                e.HasOne(ev => ev.Joueur).WithMany()
                    .HasForeignKey(ev => ev.JoueurId).OnDelete(DeleteBehavior.SetNull);
                e.Property(ev => ev.NomJoueur).HasMaxLength(200);
                e.Property(ev => ev.NomEquipe).HasMaxLength(200);
                e.HasIndex(ev => ev.MatchId);
            });

            // Articles : slug unique (adresse /actualites/{slug}) + index pour la liste publique
            modelBuilder.Entity<Article>(e =>
            {
                e.HasIndex(a => a.Slug).IsUnique();
                e.HasIndex(a => new { a.EstPublie, a.DatePublication });
            });

            // Connexion Google : un compte Google ne peut être relié qu'à un seul utilisateur F237.
            // Longueur limitée obligatoire : SQL Server ne peut pas indexer une colonne nvarchar(max).
            // (L'identifiant Google fait environ 21 chiffres ; 255 laisse de la marge.)
            modelBuilder.Entity<Utilisateur>(e =>
            {
                e.Property(u => u.GoogleId).HasMaxLength(255);
                e.HasIndex(u => u.GoogleId)
                    .IsUnique()
                    .HasFilter("[GoogleId] IS NOT NULL");
            });
        }
    }
}