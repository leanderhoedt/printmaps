#!/bin/zsh
# Ticket 103: Lighthouse 13.6.0 mobile in landscape, before (main, :3301) and after (the lane, :3300) alternating run by
# run, so both see the same host conditions. Three pairs per page and size.
export PATH=$HOME/.nvm/versions/node/v24.14.1/bin:$PATH
S=${OUT:-$(pwd)/103-runs} # where the reports go
mkdir -p $S
for size in 844x390 667x375 844x340; do
  w=${size%x*}; h=${size#*x}
  for page in "/" "/explore?place=ghent"; do
    name=$([ "$page" = "/" ] && echo landing || echo explore)
    for i in 1 2 3; do
      for pair in before:3301 after:3300; do
        tag=${pair%:*}; port=${pair#*:}
        echo "$tag $size $name $i $(date -u +%H:%M:%S) load $(uptime | sed 's/.*averages: //')" >> $S/log.txt
        perl -e "alarm 150; exec @ARGV" pnpm dlx lighthouse@13.6.0 "http://localhost:$port$page" --chrome-path="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --chrome-flags=--headless=new --only-categories=performance --form-factor=mobile --screenEmulation.mobile=true --screenEmulation.width=$w --screenEmulation.height=$h --screenEmulation.deviceScaleFactor=3 --output=json --output-path=$S/$tag-$size-$name-$i.json --quiet > /dev/null 2>&1
      done
    done
  done
done
echo done >> $S/log.txt
