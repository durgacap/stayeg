while true; do
  sleep 20
  curl -s -o /dev/null --max-time 5 http://localhost:3000/ 2>/dev/null
  if ! curl -s -o /dev/null --max-time 5 http://localhost:3000/ 2>/dev/null; then
    cd /home/z/my-project
    cp .env.backup .env 2>/dev/null
    npx next dev -p 3000 >> dev.log 2>&1
  fi
done