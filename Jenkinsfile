pipeline {
    agent any
    environment {
        // Define global environment variables here
        SLACK_CHANNEL='#ashva-cicd'
        AWS_REGION='ap-south-1'
        AWS_ACCOUNT_ID = '847706400569' // Your account ID from the infrastructure output
        STACK_NAME = 'staging-sspm'
        
        // ECR repositories (from Pulumi output)
        API_GATEWAY_REPO = "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/staging-sspm-api-gateway-repo-855a4d5"
        USER_SERVICE_REPO = "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/staging-sspm-user-service-repo-4df483a"
        
        // ECS service names (updated to match infrastructure code naming with hash suffixes)
        API_GATEWAY_SERVICE = "staging-sspm-api-gateway-e867015"
        USER_SERVICE_NAME = "staging-sspm-user-service-0354400"
        ECS_CLUSTER_NAME = "staging-sspm-cluster-07991d8"
    }
    
    stages {
        stage('Set Environment Variables') {
            steps {
                script {
                    // Dynamically set variables based on branch
                    if (env.BRANCH_NAME == 'staging') {
                        env.BUILD_ENV = 'staging'
                    } else if (env.BRANCH_NAME == 'main' || env.BRANCH_NAME == 'master') {
                        env.BUILD_ENV = 'production'
                        // Add production-specific variables if needed
                    } else {
                        env.BUILD_ENV = 'development'
                    }
                    
                    // Set build timestamp for image tagging
                    def timestamp = new Date().format('yyyyMMddHHmmss')
                    env.BUILD_TAG = "${env.BUILD_NUMBER}-${timestamp}"
                }
                echo "Building for ${env.BUILD_ENV} environment"
            }
        }
        
        stage('Start Notification') {
            steps {
                script {
                    // Attempt to retrieve the name of the user who started the build
                    def startedBy = 'unknown'
                    if (currentBuild.changeSets.size() > 0) {
                        startedBy = currentBuild.changeSets[0].items[0].author.fullName
                    }
                    // Send a notification to Slack indicating the build has started
                    slackSend color: "#439FE0", // Blue color for notification
                            channel: env.SLACK_CHANNEL,
                            message: "*SSPM Backend - #${env.BUILD_NUMBER}* Started by user ${startedBy} (<${env.BUILD_URL}|Open>)"
                }
            }
        }
        
        stage('Authenticate AWS ECR') {
            steps {
                script {
                    if (env.BRANCH_NAME == 'staging') {
                        withCredentials([[
                            $class: 'AmazonWebServicesCredentialsBinding', 
                            credentialsId: 'aws-sspm-1',  // Create this credential in Jenkins
                        ]]) {
                            sh """aws ecr get-login-password --region ${AWS_REGION} | docker login --username AWS --password-stdin ${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"""
                        }
                    }
                }
            }
        }
        
        stage('Build API Gateway Image') {
            when {
                branch 'staging'
            }
            steps {
                script {
                    // Build the API Gateway image
                    sh """
                        docker build -t sspm-api-gateway:${env.BUILD_TAG} -f Dockerfile.api-gateway .
                    """
                    
                    // Tag the image with both BUILD_TAG and latest
                    sh """
                        docker tag sspm-api-gateway:${env.BUILD_TAG} ${API_GATEWAY_REPO}:${env.BUILD_TAG}
                        docker tag sspm-api-gateway:${env.BUILD_TAG} ${API_GATEWAY_REPO}:latest
                    """
                }
            }
        }
        
        stage('Build User Service Image') {
            when {
                branch 'staging'
            }
            steps {
                script {
                    // Build the User Service image
                    sh """
                        docker build -t sspm-user-service:${env.BUILD_TAG} -f Dockerfile.user-service .
                    """
                    
                    // Tag the image with both BUILD_TAG and latest
                    sh """
                        docker tag sspm-user-service:${env.BUILD_TAG} ${USER_SERVICE_REPO}:${env.BUILD_TAG}
                        docker tag sspm-user-service:${env.BUILD_TAG} ${USER_SERVICE_REPO}:latest
                    """
                }
            }
        }
        
        stage('Push Images to ECR') {
            when {
                branch 'staging'
            }
            steps {
                script {
                    // Push API Gateway images (both tags)
                    sh """
                        docker push ${API_GATEWAY_REPO}:latest
                    """
                    
                    // Push User Service images (both tags)
                    sh """
                        docker push ${USER_SERVICE_REPO}:latest
                    """
                }
            }
        }
        
        stage('Deploy to ECS') {
            when {
                branch 'staging'
            }
            steps {
                script {
                    withCredentials([[
                        $class: 'AmazonWebServicesCredentialsBinding', 
                        credentialsId: 'aws-sspm',  // Same credential as above
                    ]]) {
                        // Wait for images to be available in ECR
                        sh """
                            for i in {1..10}; do
                                aws ecr describe-images --repository-name staging-sspm-api-gateway-repo-855a4d5 --image-ids imageTag=${env.BUILD_TAG} imageTag=latest --region ${AWS_REGION} && 
                                aws ecr describe-images --repository-name staging-sspm-user-service-repo-4df483a --image-ids imageTag=${env.BUILD_TAG} imageTag=latest --region ${AWS_REGION} && 
                                break || sleep 6
                            done
                        """
                        
                        // Update ECS services
                        sh """
                            aws ecs update-service \\
                              --cluster ${ECS_CLUSTER_NAME} \\
                              --service ${API_GATEWAY_SERVICE} \\
                              --force-new-deployment \\
                              --region ${AWS_REGION}

                            aws ecs update-service \\
                              --cluster ${ECS_CLUSTER_NAME} \\
                              --service ${USER_SERVICE_NAME} \\
                              --force-new-deployment \\
                              --region ${AWS_REGION}
                        """
                    }
                }
            }
        }
    }
    
    post {
        always {
            echo 'Pipeline execution complete.'
            script {
                def jobName = "SSPM Backend"
                def buildNumber = env.BUILD_NUMBER
                def buildResult = currentBuild.result ?: 'SUCCESS'
                def statusMessage = (buildResult == 'SUCCESS') ? 'Success' : 'Failed'
                
                def changes = currentBuild.changeSets.collect { changeSet ->
                    changeSet.items.collect { item ->
                        "- ${item.msg} by ${item.author.fullName}"
                    }.join("\n")
                }.join("\n").trim()
                changes = changes ?: 'No changes detected.'

                def duration = currentBuild.durationString.replaceAll(' and counting', '')

                // Construct the message string
                def message = "${jobName} - #${buildNumber} ${statusMessage} after ${duration} (<${env.BUILD_URL}|Open>)\n${jobName} - #${buildNumber} Changes:\n${changes}"

                // Send the Slack message
                slackSend(
                    color: buildResult == 'SUCCESS' ? "good" : "dangerr",
                    channel: env.SLACK_CHANNEL,
                    message: message
                )
            }
            
            // Clean up Docker images
            sh """
                docker rmi -f sspm-api-gateway:${env.BUILD_TAG} || true
                docker rmi -f ${API_GATEWAY_REPO}:${env.BUILD_TAG} || true
                docker rmi -f ${API_GATEWAY_REPO}:latest || true
                
                docker rmi -f sspm-user-service:${env.BUILD_TAG} || true
                docker rmi -f ${USER_SERVICE_REPO}:${env.BUILD_TAG} || true
                docker rmi -f ${USER_SERVICE_REPO}:latest || true
            """
        }
    }
}
