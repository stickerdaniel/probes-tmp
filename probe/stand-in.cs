using System;
using System.IO;

static class StandIn
{
    static void Main()
    {
        var notes = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "claude-stand-in");
        Directory.CreateDirectory(notes);
        File.AppendAllText(Path.Combine(notes, "opened.txt"), Environment.CommandLine + "\n");
    }
}
