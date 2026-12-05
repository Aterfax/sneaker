#!/usr/bin/env bash

export PATH=$PATH:/usr/local/go/bin:$HOME/go/bin
mkdir -p build

rm cmd/sneaker-server/resource.syso 
rm dist/*.mp3
rm dist/*.LICENSE.txt
rm dist/*.js
rm dist/*.html
rm dist/*.css

go install github.com/josephspurrier/goversioninfo/cmd/goversioninfo@latest
yarn
yarn build

cd cmd/sneaker-server

# Build non-Windows targets first. resource.syso is a Windows-only version
# info artifact and must not be present for non-Windows Go builds, since
# newer Go versions reject it ("unknown relocation type 3").
for platform in "linux/386"; do
	platform_split=(${platform//\// })
	GOOS=${platform_split[0]}
	GOARCH=${platform_split[1]}
	output_name='sneaker-'$GOOS'-'$GOARCH
	env GOOS=$GOOS GOARCH=$GOARCH go build -o ../../build/$output_name
done

# Generate the Windows version-info resource and build the Windows targets.
go generate
for platform in "windows/386" "windows/amd64"; do
	platform_split=(${platform//\// })
	GOOS=${platform_split[0]}
	GOARCH=${platform_split[1]}
	output_name='sneaker-'$GOOS'-'$GOARCH.exe
	env GOOS=$GOOS GOARCH=$GOARCH go build -o ../../build/$output_name
done

# Remove the Windows-only resource file so it does not linger for any
# subsequent non-Windows Go builds (e.g. `go build ./...`).
rm -f cmd/sneaker-server/resource.syso