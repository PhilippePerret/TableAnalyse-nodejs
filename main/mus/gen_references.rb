# Génère, pour chaque main.mus des tests de ScoreImage (copie), le code
# LilyPond produit par le code Ruby actuel (sans lancer LilyPond)
# Usage : ruby gen_ly.rb <dossier app> <dossier tests> <sortie.json>
require 'json'
APP, TESTS, OUT = ARGV.shift(3)
ARGV.clear
Dir.chdir(APP)
CURRENT_DIR = APP
require File.join(APP, 'required')
class MusicScore
  class Output
    def build
      Lilypond.reset
      codes = data.lines_code.map { |l| Lilypond.translate_from_music_score(l, data.options) }
      ly = Lilypond.compose(codes, data.options.merge(system: systeme))
      ($RESULTS ||= []) << {image: image_name, ly: ly}
    end
    def build_if_required ; build end
    def dest_folder ; '/tmp/nowhere' end
  end
end
res = {}
Dir["#{TESTS}/**/main.mus"].sort.each do |p|
  rel = p.sub("#{TESTS}/", '')
  $RESULTS = []
  # remise à zéro des états de classe
  MusicScore::Output.instance_variable_set(:@last_index, nil)
  # (état de classe : chaque fichier est un lancement à part)
  lp = MusicScore::Lilypond
  lp.instance_variables.each { |iv| lp.remove_instance_variable(iv) }
  begin
    MusicScore.run(path: p)
    res[rel] = {ok: true, images: $RESULTS}
  rescue Exception => e
    res[rel] = {ok: false, error: e.message, images: $RESULTS}
  end
end
File.write(OUT, JSON.pretty_generate(res))
puts "#{res.count} fichiers, #{res.values.count{|v| v[:ok]}} ok"
